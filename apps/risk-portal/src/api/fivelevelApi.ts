import { httpClient } from '@risk-platform/shared-ui';

export interface FiveLevelPageResult<T> {
  items: T[];
  records?: T[];
  total: number;
  pageNo: number;
  pageSize: number;
  hasMore?: boolean;
  [key: string]: unknown;
}

export interface FiveLevelQuery {
  secId?: string;
  fundSource?: string;
  fundSorce?: string;
  acctType?: string;
  assetManDept?: string;
  periodReviewRes?: string;
  typeStatus?: string;
  batchDate?: string;
  page?: number;
  pageSize?: number;
}

export interface FiveLevelView {
  secId: string;
  secAbbr?: string | null;
  fundSource?: string | null;
  acctType?: string | null;
  assetManDept?: string | null;
  periodReviewRes?: string | null;
  periodScoreRes?: string | null;
  batchDate?: string | null;
  typeStatus?: string | null;
  portId?: string | null;
  secfullName?: string | null;
  classNeweast?: string | null;
  [key: string]: unknown;
}

export interface FiveLevelConfirmRequest {
  fundSource?: string;
  acctType?: string;
  assetManDept?: string;
  periodReviewRes: string;
  batchDate?: string;
  [key: string]: unknown;
}

export interface FiveLevelBatchConfirmRequest {
  batchDate?: string;
  items: FiveLevelConfirmRequest[];
  [key: string]: unknown;
}

export interface FiveLevelHistoryView {
  secId?: string;
  fundSource?: string | null;
  acctType?: string | null;
  assetManDept?: string | null;
  periodReviewRes?: string | null;
  batchDate?: string | null;
  classNeweast?: string | null;
  createUser?: string | null;
  inputType?: string | null;
  [key: string]: unknown;
}

export interface FiveLevelRiskLogView {
  secId?: string;
  opinionMsg?: string | null;
  opinionTime?: string | null;
  commentMsg?: string | null;
  commentTime?: string | null;
  warnLevel?: string | null;
  createTime?: string | null;
  [key: string]: unknown;
}

export interface FiveLevelLogQuery {
  secId?: string;
  warnLevel?: string;
  startDate?: string;
  endDate?: string;
}

export interface FiveLevelLogRequest {
  secId: string;
  commentMsg?: string;
  commentTime?: string;
  warnLevel?: string;
  opinionMsg?: string;
  [key: string]: unknown;
}

export interface FiveLevelDictQuery {
  source?: string;
  code: string;
}

function normalizeList<T>(result: T[] | FiveLevelPageResult<T> | null | undefined): T[] {
  if (!result) {
    return [];
  }
  if (Array.isArray(result)) {
    return result;
  }
  if (Array.isArray(result.items)) {
    return result.items;
  }
  if (Array.isArray(result.records)) {
    return result.records;
  }
  return [];
}

function normalizePage<T>(
  result: FiveLevelPageResult<T> | T[] | null | undefined,
  page: number,
  pageSize: number,
): FiveLevelPageResult<T> {
  if (!result) {
    return { items: [], total: 0, pageNo: page, pageSize, hasMore: false };
  }
  if (Array.isArray(result)) {
    return { items: result, total: result.length, pageNo: page, pageSize, hasMore: false };
  }
  return {
    ...result,
    items: normalizeList(result),
    total: Number(result.total ?? 0),
    pageNo: Number(result.pageNo ?? page),
    pageSize: Number(result.pageSize ?? pageSize),
  };
}

export function listFiveLevelClassifications(
  params: FiveLevelQuery = {},
): Promise<FiveLevelPageResult<FiveLevelView>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  return httpClient
    .get<FiveLevelPageResult<FiveLevelView> | FiveLevelView[]>(
      '/api/v1/fivelevel/classifications',
      {
        params: {
          secId: params.secId || undefined,
          fundSource: params.fundSource || params.fundSorce || undefined,
          acctType: params.acctType || undefined,
          assetManDept: params.assetManDept || undefined,
          periodReviewRes: params.periodReviewRes || undefined,
          typeStatus: params.typeStatus || undefined,
          batchDate: params.batchDate || undefined,
          page,
          pageSize,
        },
      },
    )
    .then((result) => normalizePage(result, page, pageSize));
}

export function confirmFiveLevelClassification(
  secId: string,
  body: FiveLevelConfirmRequest,
): Promise<FiveLevelView> {
  return httpClient.post<FiveLevelView>(
    `/api/v1/fivelevel/classifications/${encodeURIComponent(secId)}/confirm`,
    body,
  );
}

export function batchConfirmFiveLevelClassifications(
  body: FiveLevelBatchConfirmRequest,
): Promise<Record<string, unknown>> {
  return httpClient.post<Record<string, unknown>>(
    '/api/v1/fivelevel/classifications/batch-confirm',
    body,
  );
}

export function listFiveLevelHistory(
  params: Pick<
    FiveLevelQuery,
    'secId' | 'fundSource' | 'fundSorce' | 'acctType' | 'assetManDept' | 'batchDate'
  > = {},
): Promise<FiveLevelHistoryView[]> {
  return httpClient
    .get<FiveLevelHistoryView[] | FiveLevelPageResult<FiveLevelHistoryView>>(
      '/api/v1/fivelevel/classifications/history',
      {
        params: {
          secId: params.secId || undefined,
          fundSource: params.fundSource || params.fundSorce || undefined,
          acctType: params.acctType || undefined,
          assetManDept: params.assetManDept || undefined,
          batchDate: params.batchDate || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function listFiveLevelRiskLogs(
  params: FiveLevelLogQuery = {},
): Promise<FiveLevelRiskLogView[]> {
  return httpClient
    .get<FiveLevelRiskLogView[] | FiveLevelPageResult<FiveLevelRiskLogView>>(
      '/api/v1/fivelevel/logs',
      {
        params: {
          secId: params.secId || undefined,
          warnLevel: params.warnLevel || undefined,
          startDate: params.startDate || undefined,
          endDate: params.endDate || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function createFiveLevelRiskLog(body: FiveLevelLogRequest): Promise<FiveLevelRiskLogView> {
  return httpClient.post<FiveLevelRiskLogView>('/api/v1/fivelevel/logs', body);
}

export function submitFiveLevelExport(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  return httpClient.post<Record<string, unknown>>('/api/v1/fivelevel/exports', body);
}

export function listFiveLevelDicts(
  params: FiveLevelDictQuery,
): Promise<Array<{ code?: string; label?: string; cnname?: string; [key: string]: unknown }>> {
  return httpClient
    .get<Array<{ code?: string; label?: string; cnname?: string; [key: string]: unknown }>>(
      '/api/v1/fivelevel/dicts',
      {
        params: {
          source: params.source || 'upms',
          code: params.code,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function describeError(error: unknown): { code: string; message: string; traceId: string } {
  const value = (error ?? {}) as Record<string, unknown>;
  const code = value.code === undefined || value.code === null ? '' : String(value.code);
  const message =
    error instanceof Error && error.message
      ? error.message
      : typeof value.message === 'string' && value.message
        ? value.message
        : String(error ?? '请求失败');
  const traceId =
    typeof value.traceId === 'string' && value.traceId
      ? value.traceId
      : typeof value.traceid === 'string'
        ? value.traceid
        : '';
  return { code, message, traceId };
}
