import { httpClient } from '@risk-platform/shared-ui';

export interface ThreeListPageResult<T> {
  items: T[];
  records?: T[];
  total: number;
  pageNo: number;
  pageSize: number;
  hasMore?: boolean;
  [key: string]: unknown;
}

export interface ThreeListQuery {
  customerId?: string;
  secId?: string;
  batch?: string;
  riskLevel?: string;
  custerName?: string;
  keyword?: string;
  isSubmit?: string;
  marketId?: string;
  riskClass?: string;
  page?: number;
  pageSize?: number;
}

export interface ThreeListSummaryView {
  customerId?: string;
  batch?: string;
  riskLevel?: string | null;
  custerName?: string | null;
  groupCompany?: string | null;
  leadManagement?: string | null;
  amountChange?: number | string | null;
  isSubmit?: string | null;
  [key: string]: unknown;
}

export interface ThreeListItemView {
  customerId?: string;
  secId?: string;
  batch?: string;
  custerName?: string | null;
  lastPeriodBanlance?: number | string | null;
  riskClass?: string | null;
  department?: string | null;
  marketId?: string | null;
  isSubmit?: string | null;
  [key: string]: unknown;
}

export interface ThreeListBatchView {
  batch?: string;
  batchDate?: string;
  isValid?: string | null;
  previousBatch?: string | null;
  [key: string]: unknown;
}

export interface ThreeListDepartmentLeadView {
  deptId?: string;
  respPerson?: string | null;
  managementPerson?: string | null;
  leadPerson?: string | null;
  createTime?: string | null;
  remark?: string | null;
  [key: string]: unknown;
}

export interface ThreeListRiskLogView {
  secId?: string;
  customerId?: string;
  riskType?: string | null;
  opinionMsg?: string | null;
  commentMsg?: string | null;
  commentTime?: string | null;
  warnLevel?: string | null;
  [key: string]: unknown;
}

export interface ThreeListRiskLogQuery {
  secId?: string;
  customerId?: string;
  riskType?: string;
  warnLevel?: string;
  startDate?: string;
  endDate?: string;
}

function normalizeList<T>(result: T[] | ThreeListPageResult<T> | null | undefined): T[] {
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
  result: ThreeListPageResult<T> | T[] | null | undefined,
  page: number,
  pageSize: number,
): ThreeListPageResult<T> {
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

export function listThreeListSummary(
  params: ThreeListQuery = {},
): Promise<ThreeListPageResult<ThreeListSummaryView>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  return httpClient
    .get<ThreeListPageResult<ThreeListSummaryView> | ThreeListSummaryView[]>(
      '/api/v1/threelist/summary',
      {
        params: {
          customerId: params.customerId || undefined,
          batch: params.batch || undefined,
          riskLevel: params.riskLevel || undefined,
          custerName: params.custerName || undefined,
          keyword: params.keyword || undefined,
          isSubmit: params.isSubmit || undefined,
          page,
          pageSize,
        },
      },
    )
    .then((result) => normalizePage(result, page, pageSize));
}

export function saveThreeListSummary(
  body: Record<string, unknown>,
): Promise<ThreeListSummaryView> {
  return httpClient.post<ThreeListSummaryView>('/api/v1/threelist/summary', body);
}

export function listThreeListItems(
  params: ThreeListQuery = {},
): Promise<ThreeListPageResult<ThreeListItemView>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  return httpClient
    .get<ThreeListPageResult<ThreeListItemView> | ThreeListItemView[]>(
      '/api/v1/threelist/items',
      {
        params: {
          customerId: params.customerId || undefined,
          secId: params.secId || undefined,
          batch: params.batch || undefined,
          marketId: params.marketId || undefined,
          riskClass: params.riskClass || undefined,
          custerName: params.custerName || undefined,
          keyword: params.keyword || undefined,
          isSubmit: params.isSubmit || undefined,
          page,
          pageSize,
        },
      },
    )
    .then((result) => normalizePage(result, page, pageSize));
}

export function saveThreeListItem(body: Record<string, unknown>): Promise<ThreeListItemView> {
  return httpClient.post<ThreeListItemView>('/api/v1/threelist/items', body);
}

export function listThreeListBatches(
  params: { isValid?: string; batch?: string } = {},
): Promise<ThreeListBatchView[]> {
  return httpClient
    .get<ThreeListBatchView[] | ThreeListPageResult<ThreeListBatchView>>(
      '/api/v1/threelist/batches',
      {
        params: {
          isValid: params.isValid || undefined,
          batch: params.batch || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function createThreeListBatch(body: { batch: string; isValid?: string }): Promise<ThreeListBatchView> {
  return httpClient.post<ThreeListBatchView>('/api/v1/threelist/batches', body);
}

export function activateThreeListBatch(batchId: string): Promise<ThreeListBatchView> {
  return httpClient.post<ThreeListBatchView>(
    `/api/v1/threelist/batches/${encodeURIComponent(batchId)}/activate`,
    {},
  );
}

export function listDepartmentLeads(
  params: { deptId?: string; keyword?: string } = {},
): Promise<ThreeListDepartmentLeadView[]> {
  return httpClient
    .get<ThreeListDepartmentLeadView[] | ThreeListPageResult<ThreeListDepartmentLeadView>>(
      '/api/v1/threelist/department-leads',
      {
        params: {
          deptId: params.deptId || undefined,
          keyword: params.keyword || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function saveDepartmentLead(
  body: Record<string, unknown>,
): Promise<ThreeListDepartmentLeadView> {
  return httpClient.post<ThreeListDepartmentLeadView>('/api/v1/threelist/department-leads', body);
}

export function listThreeListRiskLogs(
  params: ThreeListRiskLogQuery = {},
): Promise<ThreeListRiskLogView[]> {
  return httpClient
    .get<ThreeListRiskLogView[] | ThreeListPageResult<ThreeListRiskLogView>>(
      '/api/v1/threelist/risk-logs',
      {
        params: {
          secId: params.secId || undefined,
          customerId: params.customerId || undefined,
          riskType: params.riskType || undefined,
          warnLevel: params.warnLevel || undefined,
          startDate: params.startDate || undefined,
          endDate: params.endDate || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function createThreeListRiskLog(
  body: Record<string, unknown>,
): Promise<ThreeListRiskLogView> {
  return httpClient.post<ThreeListRiskLogView>('/api/v1/threelist/risk-logs', body);
}

export function submitThreeListExport(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  return httpClient.post<Record<string, unknown>>('/api/v1/threelist/exports', body);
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
