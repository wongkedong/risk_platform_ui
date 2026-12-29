import { describe, expect, it, vi } from 'vitest';
import { createHttpClient } from '../src/api/httpClient';
import { ApiError } from '../src/api/errorMap';
import type { HttpHooks, LoginTokens, TokenStore } from '../src/api/types';

function createMemoryTokenStore(initial?: Partial<LoginTokens>): TokenStore {
  let access: string | null = initial?.accessToken ?? null;
  let refresh: string | null = initial?.refreshToken ?? null;
  return {
    getAccessToken: () => access,
    getRefreshToken: () => refresh,
    setTokens(tokens) {
      access = tokens.accessToken;
      if (tokens.refreshToken !== undefined) {
        refresh = tokens.refreshToken;
      }
    },
    clear() {
      access = null;
      refresh = null;
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) =>
        name.toLowerCase() === 'content-type' ? 'application/json' : null,
    },
    text: async () => text,
  } as unknown as Response;
}

function envelope(code: string, data: unknown = null, extra: Record<string, unknown> = {}) {
  return {
    code,
    message: extra.message ?? (code === '0' ? 'OK' : 'ERROR'),
    data,
    traceId: extra.traceId ?? `trace-${code}`,
    timestamp: '2026-01-01T00:00:00+08:00',
    path: extra.path ?? '/api/v1/test',
    details: [],
  };
}

describe('httpClient (T2-3-04)', () => {
  it('injects Bearer token and unwraps ApiResponse data when code="0"', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(envelope('0', { user: 'padmin' })));
    const tokenStore = createMemoryTokenStore({ accessToken: 'access-1' });
    const client = createHttpClient({ fetchImpl, tokenStore });

    const result = await client.get<{ user: string }>('/api/v1/platform/profile');

    expect(result).toEqual({ user: 'padmin' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/platform/profile');
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer access-1');
  });

  it('refreshes token on 70001 and retries the original request once', async () => {
    const tokenStore = createMemoryTokenStore({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
    });
    const hooks: HttpHooks = {
      onUnauthorized: vi.fn(),
      onTokensRefreshed: vi.fn(),
      onError: vi.fn(),
    };
    let profileCalls = 0;
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/v1/auth/refresh') {
        return jsonResponse(envelope('0', { accessToken: 'access-2', refreshToken: 'refresh-2' }));
      }
      profileCalls += 1;
      const auth = (init?.headers as Record<string, string>)['Authorization'];
      if (auth === 'Bearer access-1') {
        return jsonResponse(envelope('70001', null, { traceId: 'trace-expired' }), 401);
      }
      return jsonResponse(envelope('0', { ok: true }));
    });
    const client = createHttpClient({ fetchImpl, tokenStore, hooks });

    const result = await client.get('/api/v1/platform/profile');

    expect(result).toEqual({ ok: true });
    expect(profileCalls).toBe(2);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    const refreshCall = fetchImpl.mock.calls.find(([url]) => url === '/api/v1/auth/refresh') as
      | [string, RequestInit]
      | undefined;
    expect(refreshCall).toBeTruthy();
    expect(JSON.parse(String(refreshCall?.[1].body))).toEqual({ refreshToken: 'refresh-1' });
    expect(tokenStore.getAccessToken()).toBe('access-2');
    expect(tokenStore.getRefreshToken()).toBe('refresh-2');
    expect(hooks.onTokensRefreshed).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: 'access-2', refreshToken: 'refresh-2' }),
    );
    expect(hooks.onUnauthorized).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent token refreshes', async () => {
    const tokenStore = createMemoryTokenStore({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
    });
    let refreshCalls = 0;
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/v1/auth/refresh') {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return jsonResponse(envelope('0', { accessToken: 'access-2', refreshToken: 'refresh-2' }));
      }
      const auth = (init?.headers as Record<string, string>)['Authorization'];
      if (auth === 'Bearer access-1') {
        return jsonResponse(envelope('70001'), 401);
      }
      return jsonResponse(envelope('0', { path: url }));
    });
    const client = createHttpClient({ fetchImpl, tokenStore });

    const [first, second] = await Promise.all([
      client.get<{ path: string }>('/api/v1/a'),
      client.get<{ path: string }>('/api/v1/b'),
    ]);

    expect(first).toEqual({ path: '/api/v1/a' });
    expect(second).toEqual({ path: '/api/v1/b' });
    expect(refreshCalls).toBe(1);
  });

  it('clears tokens and invokes logout hook when refresh fails', async () => {
    const tokenStore = createMemoryTokenStore({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
    });
    const onUnauthorized = vi.fn();
    const onError = vi.fn();
    const fetchImpl = vi.fn(async (url: string) => {
      if (url === '/api/v1/auth/refresh') {
        return jsonResponse(envelope('70002'), 401);
      }
      return jsonResponse(envelope('70001', null, { traceId: 'trace-logout' }), 401);
    });
    const client = createHttpClient({
      fetchImpl,
      tokenStore,
      hooks: { onUnauthorized, onError },
    });

    await expect(client.get('/api/v1/platform/profile')).rejects.toBeInstanceOf(ApiError);
    await expect(client.get('/api/v1/platform/profile')).rejects.toMatchObject({
      code: '70001',
      traceId: 'trace-logout',
    });

    expect(tokenStore.getAccessToken()).toBeNull();
    expect(tokenStore.getRefreshToken()).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledTimes(2);
    expect(onError).not.toHaveBeenCalled();
  });

  it('maps 40004 to a friendly message with traceId and notifies error hook', async () => {
    const onError = vi.fn();
    const onUnauthorized = vi.fn();
    const fetchImpl = vi.fn(async () =>
      jsonResponse(
        envelope('40004', null, { message: 'upstream read timeout', traceId: 'trace-40004' }),
      ),
    );
    const client = createHttpClient({
      fetchImpl,
      tokenStore: createMemoryTokenStore({ accessToken: 'access-1' }),
      hooks: { onError, onUnauthorized },
    });

    let captured: unknown;
    try {
      await client.get('/api/v1/acl/tasks/1/receipt');
    } catch (error) {
      captured = error;
    }

    expect(captured).toBeInstanceOf(ApiError);
    const apiError = captured as ApiError;
    expect(apiError.code).toBe('40004');
    expect(apiError.traceId).toBe('trace-40004');
    expect(apiError.message).toContain('算法服务超时');
    expect(apiError.message).toContain('upstream read timeout');
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0]).toBe(apiError);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('routes 70003 to the forbidden hook', async () => {
    const onForbidden = vi.fn();
    const onError = vi.fn();
    const fetchImpl = vi.fn(async () => jsonResponse(envelope('70003'), 403));
    const client = createHttpClient({
      fetchImpl,
      tokenStore: createMemoryTokenStore({ accessToken: 'access-1' }),
      hooks: { onForbidden, onError },
    });

    await expect(client.get('/api/v1/admin/cache/invalidation-logs')).rejects.toMatchObject({
      code: '70003',
    });
    let forbiddenError: unknown;
    try {
      await client.get('/api/v1/admin/cache/invalidation-logs');
    } catch (error) {
      forbiddenError = error;
    }
    expect((forbiddenError as ApiError).message).toContain('无权限访问该资源');
    expect(onForbidden).toHaveBeenCalledTimes(2);
    expect(onError).not.toHaveBeenCalled();
  });
});
