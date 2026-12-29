import { effectScope, nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useTaskProgress } from '../src/composables/useTaskProgress';
import type { EventSourceLike, TaskProgressEvent } from '../src/composables/useTaskProgress';

class MockEventSource implements EventSourceLike {
  readonly url: string;
  closed = false;
  private listeners = new Map<string, Array<(event: MessageEvent) => void>>();

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  static instances: MockEventSource[] = [];

  static reset(): void {
    MockEventSource.instances = [];
  }

  static latest(): MockEventSource {
    const item = MockEventSource.instances[MockEventSource.instances.length - 1];
    if (!item) {
      throw new Error('no EventSource instance created');
    }
    return item;
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  close(): void {
    this.closed = true;
  }

  emit(type: string, payload: unknown): void {
    const event = { data: JSON.stringify(payload) } as MessageEvent;
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }

  emitError(): void {
    const event = {} as MessageEvent;
    for (const listener of this.listeners.get('error') ?? []) {
      listener(event);
    }
  }
}

describe('useTaskProgress SSE (T2-3-04)', () => {
  afterEach(() => {
    MockEventSource.reset();
    vi.useRealTimers();
  });

  it('subscribes, dedupes by seq, handles heartbeat and closes on terminal', async () => {
    vi.useFakeTimers();
    const received: TaskProgressEvent[] = [];
    const onTerminal = vi.fn();
    const scope = effectScope();
    const progress = scope.run(() =>
      useTaskProgress({
        taskId: 'task-42',
        eventSourceFactory: (url) => new MockEventSource(url),
        onEvent: (event) => received.push(event),
        onTerminal,
      }),
    );
    if (!progress) {
      throw new Error('composable did not initialize');
    }

    const first = MockEventSource.latest();
    expect(first.url).toBe('/api/v1/acl/tasks/task-42/events/stream');

    first.emit('snapshot', {
      type: 'snapshot',
      taskId: 'task-42',
      seq: 0,
      state: 'RUNNING',
      phase: 'EXECUTE',
      progressPercent: 10,
      message: 'started',
      timestamp: '2026-01-01T00:00:00Z',
    });
    expect(progress.state.value.state).toBe('RUNNING');
    expect(progress.state.value.progressPercent).toBe(10);
    expect(progress.connected.value).toBe(true);
    expect(progress.lastEventId.value).toBe('0');

    first.emit('progress', {
      type: 'progress',
      taskId: 'task-42',
      seq: 1,
      state: 'RUNNING',
      phase: 'EXECUTE',
      progressPercent: 40,
      message: 'halfway',
    });
    // duplicate seq must be ignored even if payload differs
    first.emit('progress', {
      type: 'progress',
      taskId: 'task-42',
      seq: 1,
      progressPercent: 99,
      message: 'duplicate',
    });
    expect(progress.state.value.progressPercent).toBe(40);
    expect(progress.state.value.message).toBe('halfway');
    expect(progress.events.value).toHaveLength(2);
    expect(progress.lastEventId.value).toBe('1');

    first.emit('heartbeat', { type: 'heartbeat', taskId: 'task-42', timestamp: '2026-01-01T00:00:15Z' });
    expect(progress.state.value.lastEventAt).toBe('2026-01-01T00:00:15Z');
    expect(progress.events.value).toHaveLength(2);

    // start reconnect ladder check in a separate test; here verify terminal closes & stops.
    first.emit('terminal', {
      type: 'terminal',
      taskId: 'task-42',
      seq: 2,
      state: 'SUCCEEDED',
      phase: 'TERMINAL',
      progressPercent: 100,
      message: 'done',
    });
    await nextTick();

    expect(first.closed).toBe(true);
    expect(progress.terminal.value).toBe(true);
    expect(progress.state.value.state).toBe('SUCCEEDED');
    expect(progress.state.value.progressPercent).toBe(100);
    expect(progress.connected.value).toBe(false);
    expect(onTerminal).toHaveBeenCalledTimes(1);
    expect(received.map((event) => event.type)).toEqual(['snapshot', 'progress', 'terminal']);

    await vi.advanceTimersByTimeAsync(60000);
    expect(MockEventSource.instances).toHaveLength(1);

    scope.stop();
  });

  it('reconnects with 2s -> 5s -> 10s -> 30s backoff and keeps Last-Event-ID', async () => {
    vi.useFakeTimers();
    const reconnectDelays: number[] = [];
    const scope = effectScope();
    const progress = scope.run(() =>
      useTaskProgress({
        taskId: 'task-99',
        eventSourceFactory: (url) => new MockEventSource(url),
        onReconnect: (_attempt, delay) => reconnectDelays.push(delay),
      }),
    );
    if (!progress) {
      throw new Error('composable did not initialize');
    }

    const first = MockEventSource.latest();
    first.emit('progress', {
      type: 'progress',
      taskId: 'task-99',
      seq: 7,
      state: 'RUNNING',
      progressPercent: 30,
      message: 'working',
    });
    expect(progress.lastEventId.value).toBe('7');

    first.emitError();
    expect(first.closed).toBe(true);
    expect(progress.state.value.connected).toBe(false);
    expect(reconnectDelays).toEqual([2000]);
    await vi.advanceTimersByTimeAsync(1999);
    expect(MockEventSource.instances).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(MockEventSource.instances).toHaveLength(2);
    expect(MockEventSource.latest().url).toBe(
      '/api/v1/acl/tasks/task-99/events/stream?lastEventId=7',
    );

    MockEventSource.latest().emitError();
    expect(reconnectDelays).toEqual([2000, 5000]);
    await vi.advanceTimersByTimeAsync(4999);
    expect(MockEventSource.instances).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(MockEventSource.instances).toHaveLength(3);
    expect(MockEventSource.latest().url).toContain('lastEventId=7');

    MockEventSource.latest().emitError();
    expect(reconnectDelays).toEqual([2000, 5000, 10000]);
    await vi.advanceTimersByTimeAsync(10000);
    expect(MockEventSource.instances).toHaveLength(4);

    MockEventSource.latest().emitError();
    expect(reconnectDelays).toEqual([2000, 5000, 10000, 30000]);
    await vi.advanceTimersByTimeAsync(30000);
    expect(MockEventSource.instances).toHaveLength(5);

    // cap at 30s thereafter
    MockEventSource.latest().emitError();
    expect(reconnectDelays).toEqual([2000, 5000, 10000, 30000, 30000]);
    await vi.advanceTimersByTimeAsync(30000);
    expect(MockEventSource.instances).toHaveLength(6);
    expect(progress.state.value.reconnectAttempt).toBe(5);

    // a healthy event resets the backoff ladder
    MockEventSource.latest().emit('progress', {
      type: 'progress',
      taskId: 'task-99',
      seq: 8,
      state: 'RUNNING',
      progressPercent: 80,
    });
    MockEventSource.latest().emitError();
    expect(reconnectDelays[reconnectDelays.length - 1]).toBe(2000);

    scope.stop();
    const active = MockEventSource.latest();
    await vi.advanceTimersByTimeAsync(60000);
    expect(active.closed).toBe(true);
    expect(MockEventSource.instances).toHaveLength(6);
  });

  it('cleans up the connection when the component scope is disposed', () => {
    const scope = effectScope();
    scope.run(() =>
      useTaskProgress({
        taskId: 'task-clean',
        eventSourceFactory: (url) => new MockEventSource(url),
      }),
    );
    const active = MockEventSource.latest();
    expect(active.closed).toBe(false);
    scope.stop();
    expect(active.closed).toBe(true);
  });
});
