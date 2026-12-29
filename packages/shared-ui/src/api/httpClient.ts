import {
  ERROR_CODE_FORBIDDEN,
  ERROR_CODE_TOKEN_INVALID,
  ERROR_CODE_UNAUTHENTICATED,
  SUCCESS_CODE,
  type ApiResponse,
  type HttpClientConfig,
  type HttpHooks,
  type HttpRequestOptions,
  type LoginTokens,
  type TokenStore,
} from './types';
import { ApiError, createApiError, resolveErrorMessage } from './errorMap';
import { showApiError } from './errorNotifier';

const ACCESS_TOKEN_KEY = 'risk_platform_access_token';
const REFRESH_TOKEN_KEY = 'risk_platform_refresh_token';

export class DefaultTokenStore implements TokenStore {
  private memoryAccess: string | null = null;
  private memoryRefresh: string | null = null;

  private get storage(): Storage | null {
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
      return null;
    }
  }

  getAccessToken(): string | null {
    return this.storage?.getItem(ACCESS_TOKEN_KEY) ?? this.memoryAccess;
  }

  getRefreshToken(): string | null {
    return this.storage?.getItem(REFRESH_TOKEN_KEY) ?? this.memoryRefresh;
  }

  setTokens(tokens: LoginTokens): void {
    this.memoryAccess = tokens.accessToken;
    if (typeof tokens.refreshToken === 'string' && tokens.refreshToken.length > 0) {
      this.memoryRefresh = tokens.refreshToken;
      this.storage?.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
    }
    this.storage?.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
  }

  clear(): void {
    this.memoryAccess = null;
    this.memoryRefresh = null;
    this.storage?.removeItem(ACCESS_TOKEN_KEY);
    this.storage?.removeItem(REFRESH_TOKEN_KEY);
  }
}

function defaultUnauthorizedHandler(error: ApiError): void {
  showApiError(error);
  if (typeof window === 'undefined' || !window.location) {
    return;
  }
  try {
    if (!window.location.pathname.startsWith('/login')) {
      window.location.assign('/login');
    }
  } catch {
    // ignore navigation failures in embedded/test environments
  }
}

function defaultErrorHandler(error: ApiError): void {
  showApiError(error);
}

function isBodyInit(body: unknown): body is BodyInit {
  return (
    typeof body === 'string' ||
    (typeof FormData !== 'undefined' && body instanceof FormData) ||
    (typeof Blob !== 'undefined' && body instanceof Blob) ||
    (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) ||
    (typeof ArrayBuffer !== 'undefined' && body instanceof ArrayBuffer)
  );
}

function buildQuery(params?: HttpRequestOptions['params']): string {
  if (!params) {
    return '';
  }
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) {
      continue;
    }
    search.append(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

function resolveUrl(baseUrl: string, path: string, params?: HttpRequestOptions['params']): string {
  const basePath = baseUrl.replace(/\/$/, '');
  const rawPath = path.startsWith('/') || /^https?:\/\//i.test(path) ? path : `/${path}`;
  const normalisedPath = baseUrl && !/^https?:\/\//i.test(rawPath) ? `${basePath}${rawPath}` : rawPath;
  return `${normalisedPath}${buildQuery(params)}`;
}

interface ParsedEnvelope {
  code: string;
  message: string;
  data: unknown;
  traceId: string;
  timestamp: string;
  path?: string | null;
  details?: ApiResponse['details'];
}

export class HttpClient {
  private readonly config: Required<
    Pick<HttpClientConfig, 'baseUrl' | 'refreshPath' | 'authHeader' | 'credentials'>
  > &
    Pick<HttpClientConfig, 'fetchImpl'>;
  private readonly hooks: HttpHooks;
  private readonly tokenStore: TokenStore;
  private refreshPromise: Promise<LoginTokens> | null = null;

  constructor(config: HttpClientConfig = {}) {
    this.config = {
      baseUrl: config.baseUrl ?? '',
      refreshPath: config.refreshPath ?? '/api/v1/auth/refresh',
      authHeader: config.authHeader ?? 'Authorization',
      credentials: config.credentials ?? 'include',
      fetchImpl: config.fetchImpl,
    };
    this.tokenStore = config.tokenStore ?? new DefaultTokenStore();
    this.hooks = config.hooks ?? {
      onUnauthorized: defaultUnauthorizedHandler,
      onForbidden: defaultErrorHandler,
      onError: defaultErrorHandler,
    };
  }

  get authTokenStore(): TokenStore {
    return this.tokenStore;
  }

  get authHooks(): HttpHooks {
    return this.hooks;
  }

  setTokens(tokens: LoginTokens): void {
    this.tokenStore.setTokens(tokens);
  }

  clearTokens(): void {
    this.tokenStore.clear();
  }

  setHooks(hooks: Partial<HttpHooks>): void {
    Object.assign(this.hooks, hooks);
  }

  get<T = unknown>(path: string, options: Omit<HttpRequestOptions, 'method'> = {}): Promise<T> {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  post<T = unknown>(
    path: string,
    body?: unknown,
    options: Omit<HttpRequestOptions, 'method' | 'body'> = {},
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: 'POST', body });
  }

  put<T = unknown>(
    path: string,
    body?: unknown,
    options: Omit<HttpRequestOptions, 'method' | 'body'> = {},
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: 'PUT', body });
  }

  patch<T = unknown>(
    path: string,
    body?: unknown,
    options: Omit<HttpRequestOptions, 'method' | 'body'> = {},
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: 'PATCH', body });
  }

  delete<T = unknown>(path: string, options: Omit<HttpRequestOptions, 'method'> = {}): Promise<T> {
    return this.request<T>(path, { ...options, method: 'DELETE' });
  }

  async request<T = unknown>(path: string, options: HttpRequestOptions = {}): Promise<T> {
    const authRequired = options.auth !== false;
    const canRetry = options.retryOnUnauthorized !== false;
    let refreshedOnce = false;

    for (;;) {
      const response = await this.performFetch(path, options);
      const envelope = await this.readEnvelope(response);
      const code = envelope?.code ?? String(response.status);
      const traceId =
        envelope?.traceId && envelope.traceId.length > 0
          ? envelope.traceId
          : (response.headers?.get?.('X-Trace-Id') ?? '');
      const isUnauthorized =
        code === ERROR_CODE_UNAUTHENTICATED ||
        code === ERROR_CODE_TOKEN_INVALID ||
        response.status === 401;

      if (response.ok && code === SUCCESS_CODE) {
        if (options.raw) {
          return envelope as unknown as T;
        }
        return (envelope?.data ?? null) as T;
      }

      if (isUnauthorized && authRequired && canRetry && !refreshedOnce) {
        refreshedOnce = true;
        try {
          await this.refreshTokens();
          continue;
        } catch {
          const authError = this.toApiError(envelope, response.status, path, code, traceId);
          this.tokenStore.clear();
          this.hooks.onUnauthorized?.(authError);
          throw authError;
        }
      }

      const apiError = this.toApiError(envelope, response.status, path, code, traceId);

      if (isUnauthorized) {
        this.tokenStore.clear();
        this.hooks.onUnauthorized?.(apiError);
        throw apiError;
      }
      if (code === ERROR_CODE_FORBIDDEN || response.status === 403) {
        this.hooks.onForbidden?.(apiError);
        throw apiError;
      }
      this.hooks.onError?.(apiError);
      throw apiError;
    }
  }

  private toApiError(
    envelope: ParsedEnvelope | null,
    status: number,
    path: string,
    fallbackCode: string,
    fallbackTraceId = '',
  ): ApiError {
    const code = envelope?.code ?? fallbackCode;
    return createApiError({
      code,
      message: resolveErrorMessage(code, envelope?.message),
      traceId: envelope?.traceId && envelope.traceId.length > 0 ? envelope.traceId : fallbackTraceId,
      status,
      path: envelope?.path ?? path,
      details: envelope?.details,
      timestamp: envelope?.timestamp,
    });
  }

  private async refreshTokens(): Promise<LoginTokens> {
    if (!this.refreshPromise) {
      this.refreshPromise = this.performRefresh().finally(() => {
        this.refreshPromise = null;
      });
    }
    return this.refreshPromise;
  }

  private async performRefresh(): Promise<LoginTokens> {
    const refreshToken = this.tokenStore.getRefreshToken();
    const body = refreshToken ? { refreshToken } : {};
    const response = await this.performFetch(this.config.refreshPath, {
      method: 'POST',
      body,
      auth: false,
      retryOnUnauthorized: false,
    });
    const envelope = await this.readEnvelope(response);
    if (!response.ok || envelope?.code !== SUCCESS_CODE) {
      const code = envelope?.code ?? String(response.status || ERROR_CODE_UNAUTHENTICATED);
      throw createApiError({
        code,
        message: resolveErrorMessage(code, envelope?.message),
        traceId: envelope?.traceId ?? '',
        status: response.status,
      });
    }
    const data = (envelope?.data ?? {}) as Partial<LoginTokens>;
    if (!data.accessToken) {
      throw createApiError({
        code: ERROR_CODE_TOKEN_INVALID,
        message: resolveErrorMessage(ERROR_CODE_TOKEN_INVALID),
        traceId: envelope?.traceId ?? '',
        status: response.status,
      });
    }
    const nextTokens: LoginTokens = {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken ?? refreshToken ?? undefined,
      expiresIn: data.expiresIn,
    };
    this.tokenStore.setTokens(nextTokens);
    this.hooks.onTokensRefreshed?.(nextTokens);
    return nextTokens;
  }

  private async performFetch(path: string, options: HttpRequestOptions): Promise<Response> {
    const fetchImpl =
      this.config.fetchImpl ??
      (globalThis.fetch
        ? (url: string, init?: RequestInit) => globalThis.fetch(url, init)
        : undefined);
    if (!fetchImpl) {
      throw createApiError({
        code: '90000',
        message: resolveErrorMessage('90000', '当前运行环境不支持 fetch'),
        traceId: '',
      });
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(options.headers ?? {}),
    };
    if (options.auth !== false) {
      const token = this.tokenStore.getAccessToken();
      if (token) {
        headers[this.config.authHeader] = `Bearer ${token}`;
      }
    }

    let body: BodyInit | undefined;
    if (options.body !== undefined && options.body !== null) {
      if (isBodyInit(options.body)) {
        body = options.body;
      } else {
        body = JSON.stringify(options.body);
        if (!Object.keys(headers).some((key) => key.toLowerCase() === 'content-type')) {
          headers['Content-Type'] = 'application/json';
        }
      }
    }

    const url = resolveUrl(this.config.baseUrl, path, options.params);
    const init: RequestInit = {
      method: options.method ?? 'GET',
      headers,
      body,
      credentials: this.config.credentials,
    };
    if (options.signal) {
      init.signal = options.signal;
    }
    if (typeof options.timeoutMs === 'number' && options.timeoutMs > 0) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), options.timeoutMs);
      if (options.signal) {
        options.signal.addEventListener('abort', () => controller.abort(), { once: true });
      }
      init.signal = controller.signal;
      try {
        return await fetchImpl(url, init);
      } finally {
        clearTimeout(timer);
      }
    }
    return fetchImpl(url, init);
  }

  private async readEnvelope(response: Response): Promise<ParsedEnvelope | null> {
    try {
      const text = await response.text();
      if (!text) {
        return response.ok
          ? { code: SUCCESS_CODE, message: 'OK', data: undefined, traceId: '', timestamp: '' }
          : null;
      }
      const parsed = JSON.parse(text) as Partial<ApiResponse>;
      if (parsed && typeof parsed.code === 'string') {
        return {
          code: parsed.code,
          message: typeof parsed.message === 'string' ? parsed.message : '',
          data: parsed.data,
          traceId: typeof parsed.traceId === 'string' ? parsed.traceId : '',
          timestamp: typeof parsed.timestamp === 'string' ? parsed.timestamp : '',
          path: parsed.path,
          details: parsed.details,
        };
      }
      return null;
    } catch {
      return null;
    }
  }
}

export function createHttpClient(config: HttpClientConfig = {}): HttpClient {
  return new HttpClient(config);
}

export const httpClient = new HttpClient();

export type { ApiError };
