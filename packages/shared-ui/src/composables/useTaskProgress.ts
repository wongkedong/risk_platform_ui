import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue';

export type TaskProgressEventType = 'snapshot' | 'progress' | 'heartbeat' | 'terminal';

export interface TaskProgressEvent {
  type: TaskProgressEventType;
  taskId: string;
  seq?: number;
  state?: string;
  phase?: string;
  progressPercent?: number;
  message?: string;
  errorCode?: string | null;
  timestamp?: string;
}

export interface TaskProgressState {
  taskId: string;
  state: string;
  phase: string;
  progressPercent: number;
  message: string;
  errorCode: string | null;
  terminal: boolean;
  connected: boolean;
  lastSeq: number;
  lastEventAt: string | null;
  reconnectAttempt: number;
}

export interface EventSourceLike {
  close(): void;
  addEventListener(type: string, listener: (event: MessageEvent) => void): void;
}

export interface UseTaskProgressOptions {
  taskId: MaybeRefOrGetter<string>;
  autoStart?: boolean;
  urlBuilder?: (taskId: string, lastEventId: string | null) => string;
  eventSourceFactory?: (url: string) => EventSourceLike;
  backoffMs?: readonly number[];
  onEvent?: (event: TaskProgressEvent) => void;
  onTerminal?: (event: TaskProgressEvent) => void;
  onReconnect?: (attempt: number, delayMs: number, lastEventId: string | null) => void;
}

export const DEFAULT_SSE_BACKOFF_MS = [2000, 5000, 10000, 30000] as const;
export const TASK_EVENTS_STREAM_BASE = '/api/v1/acl/tasks';

export function buildTaskEventsStreamUrl(taskId: string, lastEventId: string | null = null): string {
  const base = `${TASK_EVENTS_STREAM_BASE}/${encodeURIComponent(taskId)}/events/stream`;
  if (lastEventId !== null && lastEventId !== '') {
    return `${base}?lastEventId=${encodeURIComponent(lastEventId)}`;
  }
  return base;
}

function createDefaultEventSource(url: string): EventSourceLike {
  if (typeof EventSource === 'undefined') {
    throw new Error('EventSource is not available in current environment');
  }
  return new EventSource(url, { withCredentials: true });
}

function createInitialState(taskId: string): TaskProgressState {
  return {
    taskId,
    state: '',
    phase: '',
    progressPercent: 0,
    message: '',
    errorCode: null,
    terminal: false,
    connected: false,
    lastSeq: -1,
    lastEventAt: null,
    reconnectAttempt: 0,
  };
}

function parseEventPayload(raw: MessageEvent): Partial<TaskProgressEvent> | null {
  try {
    if (typeof raw.data === 'string') {
      const parsed: unknown = JSON.parse(raw.data);
      return parsed && typeof parsed === 'object'
        ? (parsed as Partial<TaskProgressEvent>)
        : null;
    }
    if (raw.data && typeof raw.data === 'object') {
      return raw.data as Partial<TaskProgressEvent>;
    }
    return null;
  } catch {
    return null;
  }
}

export function useTaskProgress(options: UseTaskProgressOptions) {
  const backoff = options.backoffMs ?? DEFAULT_SSE_BACKOFF_MS;
  const state = ref<TaskProgressState>(createInitialState(toValue(options.taskId)));
  const events = ref<TaskProgressEvent[]>([]);
  const lastEvent = ref<TaskProgressEvent | null>(null);

  let source: EventSourceLike | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let attemptIndex = 0;
  let generation = 0;

  const connected = computed(() => state.value.connected);
  const terminal = computed(() => state.value.terminal);
  const lastEventId = computed(() =>
    state.value.lastSeq >= 0 ? String(state.value.lastSeq) : null,
  );
  const reconnectAttempt = computed(() => state.value.reconnectAttempt);

  function clearReconnectTimer(): void {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function closeSource(): void {
    if (source) {
      const active = source;
      source = null;
      try {
        active.close();
      } catch {
        // ignore close errors
      }
    }
  }

  function appendEvent(event: TaskProgressEvent): void {
    events.value = [...events.value.slice(-499), event];
    lastEvent.value = event;
  }

  function handleTerminal(): void {
    state.value.terminal = true;
    state.value.connected = false;
    stopped = true;
    clearReconnectTimer();
    closeSource();
  }

  function handleIncoming(type: TaskProgressEventType, raw: MessageEvent): void {
    const payload = parseEventPayload(raw);
    if (!payload) {
      return;
    }
    if (type === 'heartbeat') {
      state.value.lastEventAt =
        typeof payload.timestamp === 'string' ? payload.timestamp : new Date().toISOString();
      state.value.connected = true;
      return;
    }

    const seq = typeof payload.seq === 'number' && Number.isFinite(payload.seq) ? payload.seq : null;
    if (seq !== null) {
      // Strictly monotonic sequence dedupe (also removes duplicate snapshot after reconnect).
      if (seq <= state.value.lastSeq) {
        return;
      }
      state.value.lastSeq = seq;
    }

    const event: TaskProgressEvent = {
      type,
      taskId:
        typeof payload.taskId === 'string' && payload.taskId.length > 0
          ? payload.taskId
          : state.value.taskId,
      seq: seq ?? undefined,
      state: typeof payload.state === 'string' ? payload.state : undefined,
      phase: typeof payload.phase === 'string' ? payload.phase : undefined,
      progressPercent:
        typeof payload.progressPercent === 'number' ? payload.progressPercent : undefined,
      message: typeof payload.message === 'string' ? payload.message : undefined,
      errorCode:
        typeof payload.errorCode === 'string' || payload.errorCode === null
          ? payload.errorCode
          : undefined,
      timestamp:
        typeof payload.timestamp === 'string' ? payload.timestamp : new Date().toISOString(),
    };

    state.value.connected = true;
    state.value.lastEventAt = event.timestamp ?? new Date().toISOString();
    if (event.state !== undefined) {
      state.value.state = event.state;
    }
    if (event.phase !== undefined) {
      state.value.phase = event.phase;
    }
    if (event.progressPercent !== undefined) {
      state.value.progressPercent = event.progressPercent;
    }
    if (event.message !== undefined) {
      state.value.message = event.message;
    }
    if (event.errorCode !== undefined) {
      state.value.errorCode = event.errorCode;
    }
    // A healthy sequenced event proves connectivity; reset the backoff ladder.
    attemptIndex = 0;

    appendEvent(event);
    options.onEvent?.(event);

    if (type === 'terminal') {
      handleTerminal();
      options.onTerminal?.(event);
    } else if (payload.type === 'terminal') {
      options.onTerminal?.(event);
    }
  }

  function scheduleReconnect(): void {
    if (stopped || state.value.terminal) {
      return;
    }
    const delays = backoff.length > 0 ? backoff : DEFAULT_SSE_BACKOFF_MS;
    const delay = delays[Math.min(attemptIndex, delays.length - 1)];
    attemptIndex += 1;
    state.value.reconnectAttempt += 1;
    const pendingLastEventId = lastEventId.value;
    options.onReconnect?.(state.value.reconnectAttempt, delay, pendingLastEventId);
    clearReconnectTimer();
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  }

  function handleError(activeSource: EventSourceLike): void {
    if (source !== activeSource || stopped) {
      return;
    }
    state.value.connected = false;
    closeSource();
    scheduleReconnect();
  }

  function connect(): void {
    if (stopped || state.value.terminal) {
      return;
    }
    const taskId = state.value.taskId;
    if (!taskId) {
      return;
    }
    closeSource();
    const currentGeneration = ++generation;
    const urlBuilder = options.urlBuilder ?? buildTaskEventsStreamUrl;
    const url = urlBuilder(taskId, lastEventId.value);
    const factory = options.eventSourceFactory ?? createDefaultEventSource;

    let es: EventSourceLike;
    try {
      es = factory(url);
    } catch {
      state.value.connected = false;
      scheduleReconnect();
      return;
    }
    source = es;

    const bind = (type: TaskProgressEventType): void => {
      es.addEventListener(type, (raw: MessageEvent) => {
        if (source !== es || generation !== currentGeneration) {
          return;
        }
        handleIncoming(type, raw);
      });
    };
    bind('snapshot');
    bind('progress');
    bind('heartbeat');
    bind('terminal');

    es.addEventListener('open', () => {
      if (source !== es || generation !== currentGeneration) {
        return;
      }
      state.value.connected = true;
    });
    es.addEventListener('error', () => {
      if (source !== es || generation !== currentGeneration) {
        return;
      }
      handleError(es);
    });
  }

  function resetForTask(taskId: string): void {
    events.value = [];
    lastEvent.value = null;
    state.value = createInitialState(taskId);
    attemptIndex = 0;
  }

  function start(): void {
    if (state.value.terminal) {
      return;
    }
    stopped = false;
    clearReconnectTimer();
    closeSource();
    connect();
  }

  function stop(): void {
    stopped = true;
    clearReconnectTimer();
    closeSource();
    state.value.connected = false;
  }

  const initialTaskId = toValue(options.taskId);
  if (initialTaskId && options.autoStart !== false) {
    start();
  }

  watch(
    () => toValue(options.taskId),
    (nextTaskId, previousTaskId) => {
      if (nextTaskId === previousTaskId) {
        return;
      }
      stop();
      resetForTask(nextTaskId);
      if (nextTaskId && options.autoStart !== false) {
        start();
      }
    },
  );

  if (getCurrentScope()) {
    onScopeDispose(() => {
      stop();
    });
  }

  return {
    state,
    progress: state,
    events,
    lastEvent,
    connected,
    terminal,
    lastEventId,
    reconnectAttempt,
    start,
    stop,
    dispose: stop,
  };
}

export type UseTaskProgressReturn = {
  state: Ref<TaskProgressState>;
  progress: Ref<TaskProgressState>;
  events: Ref<TaskProgressEvent[]>;
  lastEvent: Ref<TaskProgressEvent | null>;
  connected: ComputedRef<boolean>;
  terminal: ComputedRef<boolean>;
  lastEventId: ComputedRef<string | null>;
  reconnectAttempt: ComputedRef<number>;
  start: () => void;
  stop: () => void;
  dispose: () => void;
};
