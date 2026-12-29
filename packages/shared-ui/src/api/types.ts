import type { ApiError } from './errorMap';

export interface ErrorDetail {
  field?: string;
  reason?: string;
  retryable?: boolean;
}

export interface ApiResponse<T = unknown> {
  code: string;
  message: string;
  data: T;
  traceId: string;
  timestamp: string;
  path?: string | null;
  details?: ErrorDetail[];
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  traceId: string;
  status?: number;
  path?: string | null;
  details?: ErrorDetail[];
  timestamp?: string;
}

export interface LoginTokens {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
}

export interface TablePreference {
  sorting?: Array<{ id: string; desc: boolean }>;
  columnVisibility?: Record<string, boolean>;
}

export interface HttpRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  params?: Record<string, string | number | boolean | null | undefined>;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  auth?: boolean;
  retryOnUnauthorized?: boolean;
  /** Skip automatic ApiResponse envelope unwrapping. */
  raw?: boolean;
  timeoutMs?: number;
}

export interface TokenStore {
  getAccessToken(): string | null;
  getRefreshToken(): string | null;
  setTokens(tokens: LoginTokens): void;
  clear(): void;
}

export interface HttpHooks {
  onUnauthorized?: (error: ApiError) => void;
  onForbidden?: (error: ApiError) => void;
  onError?: (error: ApiError) => void;
  onTokensRefreshed?: (tokens: LoginTokens) => void;
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface HttpClientConfig {
  baseUrl?: string;
  refreshPath?: string;
  authHeader?: string;
  fetchImpl?: FetchLike;
  tokenStore?: TokenStore;
  hooks?: HttpHooks;
  credentials?: RequestCredentials;
}

export const SUCCESS_CODE = '0';
export const ERROR_CODE_UNAUTHENTICATED = '70001';
export const ERROR_CODE_TOKEN_INVALID = '70002';
export const ERROR_CODE_FORBIDDEN = '70003';
export const ERROR_CODE_ACCOUNT_LOCKED = '70004';
