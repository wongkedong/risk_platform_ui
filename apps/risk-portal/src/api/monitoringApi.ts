import { httpClient } from '@risk-platform/shared-ui';

export interface PageResult<T> {
  items: T[];
  records?: T[];
  total: number;
  pageNo: number;
  pageSize: number;
  hasMore?: boolean;
  [key: string]: unknown;
}

export interface PageQuery {
  page?: number;
  pageSize?: number;
}

function normalizeList<T>(result: T[] | PageResult<T> | null | undefined): T[] {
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
  result: PageResult<T> | T[] | null | undefined,
  page: number,
  pageSize: number,
): PageResult<T> {
  if (!result) {
    return { items: [], total: 0, pageNo: page, pageSize, hasMore: false };
  }
  if (Array.isArray(result)) {
    return {
      items: result,
      total: result.length,
      pageNo: page,
      pageSize,
      hasMore: false,
    };
  }
  return {
    ...result,
    items: normalizeList(result),
    total: Number(result.total ?? 0),
    pageNo: Number(result.pageNo ?? page),
    pageSize: Number(result.pageSize ?? pageSize),
  };
}

// ------------------------------------------------------------------ overview & analysis

export interface MonitoringOverviewSummary {
  bizDate?: string;
  totalCount?: number | string;
  normalCount?: number | string;
  warningCount?: number | string;
  approvalCount?: number | string;
  violationCount?: number | string;
  warnCount?: number | string;
  approveCount?: number | string;
  foulCount?: number | string;
  portfolioCount?: number | string;
  indicatorCount?: number | string;
  warningRate?: number | string;
  approvalRate?: number | string;
  violationRate?: number | string;
  [key: string]: unknown;
}

export interface MonitoringTrendPoint {
  date?: string;
  bizDate?: string;
  totalCount?: number | string;
  normalCount?: number | string;
  warningCount?: number | string;
  approvalCount?: number | string;
  violationCount?: number | string;
  warnCount?: number | string;
  approveCount?: number | string;
  foulCount?: number | string;
  [key: string]: unknown;
}

export interface MonitoringAnalysisRow {
  portfolioId?: string;
  indId?: string;
  supDate?: string | null;
  supFrequency?: string | null;
  supVal?: string | number | null;
  supStat?: string | null;
  supUniteStat?: string | null;
  warnCond?: string | null;
  approveCond?: string | null;
  foulCond?: string | null;
  foulDays?: number | null;
  mathProcess?: string | null;
  conFoulDays?: number | null;
  [key: string]: unknown;
}

export interface MonitoringAnalysisDetailRow {
  portfolioId?: string;
  indId?: string;
  supDate?: string | null;
  supFrequency?: string | null;
  assetCode?: string | null;
  assetName?: string | null;
  supVal?: string | number | null;
  mathProcess?: string | null;
  supStat?: string | null;
  [key: string]: unknown;
}

export interface OverviewQuery {
  bizDate?: string;
}

export interface OverviewTrendQuery {
  startDate?: string;
  endDate?: string;
}

export interface AnalysisQuery extends PageQuery {
  portfolioId?: string;
  indId?: string;
  supStat?: string;
  status?: string;
  violationLevel?: string;
  keyword?: string;
  startDate?: string;
  endDate?: string;
}

export function fetchMonitoringSummary(
  params: OverviewQuery = {},
): Promise<MonitoringOverviewSummary> {
  return httpClient.get<MonitoringOverviewSummary>('/api/v1/monitoring/runtime/overview/summary', {
    params: { bizDate: params.bizDate || undefined },
  });
}

export function fetchMonitoringTrend(
  params: OverviewTrendQuery = {},
): Promise<MonitoringTrendPoint[]> {
  return httpClient
    .get<MonitoringTrendPoint[] | PageResult<MonitoringTrendPoint>>(
      '/api/v1/monitoring/runtime/overview/trend',
      {
        params: {
          startDate: params.startDate || undefined,
          endDate: params.endDate || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function listRiskAnalysisResults(
  params: AnalysisQuery = {},
): Promise<PageResult<MonitoringAnalysisRow>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  return httpClient
    .get<PageResult<MonitoringAnalysisRow> | MonitoringAnalysisRow[]>(
      '/api/v1/monitoring/runtime/analysis/results',
      {
        params: {
          portfolioId: params.portfolioId || undefined,
          indId: params.indId || undefined,
          supStat: params.supStat || params.status || undefined,
          violationLevel: params.violationLevel || undefined,
          keyword: params.keyword || undefined,
          startDate: params.startDate || undefined,
          endDate: params.endDate || undefined,
          page,
          pageSize,
        },
      },
    )
    .then((result) => normalizePage(result, page, pageSize));
}

export function fetchRiskAnalysisDetails(
  indId: string,
  params: { portfolioId?: string; assetCode?: string; startDate?: string; endDate?: string } = {},
): Promise<MonitoringAnalysisDetailRow[]> {
  return httpClient
    .get<MonitoringAnalysisDetailRow[] | PageResult<MonitoringAnalysisDetailRow>>(
      `/api/v1/monitoring/runtime/analysis/results/${encodeURIComponent(indId)}/details`,
      {
        params: {
          portfolioId: params.portfolioId || undefined,
          assetCode: params.assetCode || undefined,
          startDate: params.startDate || undefined,
          endDate: params.endDate || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

// ------------------------------------------------------------------ indicator & parameter config

export interface IndicatorView {
  indId: string;
  indName?: string | null;
  indType?: string | null;
  expr?: string | null;
  supType?: string | null;
  isEnabled?: string | null;
  status?: string | null;
  riskCate?: string | null;
  [key: string]: unknown;
}

export type IndicatorRequest = Partial<Omit<IndicatorView, 'indId'>> & {
  indId?: string;
} & Record<string, unknown>;

export interface IndicatorParamView {
  paraCode: string;
  paraName?: string | null;
  modelCode?: string | null;
  paramDataType?: string | null;
  isForbid?: string | null;
  details?: Array<{
    paraGranularity?: string;
    paraDisplayType?: string;
    content?: string;
  }>;
  [key: string]: unknown;
}

export interface IndicatorParamRequest {
  paraCode: string;
  paraName?: string;
  isForbid?: string;
  modelCode?: string;
  paramDataType?: string;
  details?: Array<{
    paraGranularity?: string;
    paraDisplayType?: string;
    content?: string;
  }>;
  [key: string]: unknown;
}

export interface PortfolioIndicatorView {
  portfolioId?: string;
  indId?: string;
  portfolioLevel?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  [key: string]: unknown;
}

export interface PortfolioIndicatorRequest {
  portfolioId: string;
  indId: string;
  portfolioLevel?: string;
  startDate?: string;
  endDate?: string;
  [key: string]: unknown;
}

export interface PortfolioPackageView {
  ptlBagId?: string;
  ptlBagName?: string | null;
  [key: string]: unknown;
}

export interface PortfolioPackageRequest {
  ptlBagId: string;
  ptlBagName?: string;
  portfolioIds: string[];
  [key: string]: unknown;
}

export interface SpecificAssetView {
  specificId: string;
  branch?: number | string | null;
  type1?: string | null;
  type2?: string | null;
  type3?: string | null;
  type4?: string | null;
  finprodId?: string | null;
  isFlowLimited?: string | null;
  isEarlyWithdrawals?: string | null;
  [key: string]: unknown;
}

export interface SpecificAssetRequest {
  specificId?: string;
  branch: number | string;
  type1?: string;
  type2?: string;
  type3?: string;
  type4?: string;
  finprodId?: string;
  isFlowLimited?: string;
  isEarlyWithdrawals?: string;
  [key: string]: unknown;
}

export interface IndicatorQuery extends PageQuery {
  keyword?: string;
  supType?: string;
  indType?: string;
  riskCate?: string;
}

export function listIndicators(params: IndicatorQuery = {}): Promise<IndicatorView[]> {
  return httpClient
    .get<IndicatorView[] | PageResult<IndicatorView>>('/api/v1/monitoring/config/indicators', {
      params: {
        keyword: params.keyword || undefined,
        supType: params.supType || undefined,
        indType: params.indType || undefined,
        riskCate: params.riskCate || undefined,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 200,
      },
    })
    .then((result) => normalizeList(result));
}

export function createIndicator(body: IndicatorRequest): Promise<IndicatorView> {
  return httpClient.post<IndicatorView>('/api/v1/monitoring/config/indicators', body);
}

export function updateIndicator(indId: string, body: IndicatorRequest): Promise<IndicatorView> {
  return httpClient.put<IndicatorView>(
    `/api/v1/monitoring/config/indicators/${encodeURIComponent(indId)}`,
    body,
  );
}

export function listIndicatorParams(paraCode?: string): Promise<IndicatorParamView[]> {
  return httpClient
    .get<IndicatorParamView[] | PageResult<IndicatorParamView>>(
      '/api/v1/monitoring/config/indicators/params',
      { params: { paraCode: paraCode || undefined } },
    )
    .then((result) => normalizeList(result));
}

export function saveIndicatorParams(body: IndicatorParamRequest): Promise<IndicatorParamView> {
  return httpClient.put<IndicatorParamView>('/api/v1/monitoring/config/indicators/params', body);
}

export function listPortfolioIndicators(
  params: { portfolioId?: string; indId?: string } = {},
): Promise<PortfolioIndicatorView[]> {
  return httpClient
    .get<PortfolioIndicatorView[] | PageResult<PortfolioIndicatorView>>(
      '/api/v1/monitoring/config/portfolio-indicators',
      {
        params: {
          portfolioId: params.portfolioId || undefined,
          indId: params.indId || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function bindPortfolioIndicator(
  body: PortfolioIndicatorRequest,
): Promise<PortfolioIndicatorView> {
  return httpClient.post<PortfolioIndicatorView>(
    '/api/v1/monitoring/config/portfolio-indicators',
    body,
  );
}

export function listPortfolioPackages(keyword?: string): Promise<PortfolioPackageView[]> {
  return httpClient
    .get<PortfolioPackageView[] | PageResult<PortfolioPackageView>>(
      '/api/v1/monitoring/config/packages',
      { params: { keyword: keyword || undefined } },
    )
    .then((result) => normalizeList(result));
}

export function savePortfolioPackage(
  body: PortfolioPackageRequest,
): Promise<PortfolioPackageView> {
  return httpClient.post<PortfolioPackageView>('/api/v1/monitoring/config/packages', body);
}

export function executeAutoRelate(
  body: { indId?: string; ruleId?: string },
): Promise<Record<string, unknown>> {
  return httpClient.post<Record<string, unknown>>(
    '/api/v1/monitoring/config/auto-relate/execute',
    body,
  );
}

export function listSpecificAssets(
  params: { keyword?: string; finprodId?: string } = {},
): Promise<SpecificAssetView[]> {
  return httpClient
    .get<SpecificAssetView[] | PageResult<SpecificAssetView>>(
      '/api/v1/monitoring/config/specific-assets',
      {
        params: {
          keyword: params.keyword || undefined,
          finprodId: params.finprodId || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function createSpecificAsset(body: SpecificAssetRequest): Promise<SpecificAssetView> {
  return httpClient.post<SpecificAssetView>('/api/v1/monitoring/config/specific-assets', body);
}

export function updateSpecificAsset(
  specificId: string,
  body: SpecificAssetRequest,
): Promise<SpecificAssetView> {
  return httpClient.put<SpecificAssetView>(
    `/api/v1/monitoring/config/specific-assets/${encodeURIComponent(specificId)}`,
    body,
  );
}

// ------------------------------------------------------------------ rectifications, reminds & logs

export interface RectifyView {
  seqNo?: string;
  rectifyId?: string;
  rectifyName?: string | null;
  createUser?: string | null;
  createTime?: string | null;
  updateUser?: string | null;
  updateTime?: string | null;
  inputType?: string | null;
  details?: RectifyDetailView[];
  [key: string]: unknown;
}

export interface RectifyDetailView {
  seqNo?: string;
  sn?: string | number | null;
  rectifyId?: string | null;
  issueType?: string | null;
  issueSource?: string | null;
  issueText?: string | null;
  rectifyPlan?: string | null;
  rectifyStartDate?: string | null;
  rectifyEndDate?: string | null;
  isRectify?: string | null;
  rectifyContact?: string | null;
  isRecognized?: string | null;
  [key: string]: unknown;
}

export interface RectifyRequest {
  seqNo?: string;
  rectifyId?: string;
  rectifyName?: string;
  inputType?: string;
  details?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface RectifyQuery extends PageQuery {
  keyword?: string;
}

export interface MonitorLogRow {
  logId?: string;
  functionId?: string | null;
  portfolioId?: string | null;
  indId?: string | null;
  logLvl?: string | null;
  message?: string | null;
  logTime?: string | null;
  createUser?: string | null;
  createDept?: string | null;
  createTime?: string | null;
  [key: string]: unknown;
}

export interface MonitorLogQuery extends PageQuery {
  logDate?: string;
  startDate?: string;
  endDate?: string;
  logLvl?: string;
  level?: string;
  portfolioId?: string;
  indId?: string;
  functionId?: string;
  keyword?: string;
}

export function listRectifications(params: RectifyQuery = {}): Promise<PageResult<RectifyView>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  return httpClient
    .get<PageResult<RectifyView> | RectifyView[]>('/api/v1/monitoring/runtime/rectifications', {
      params: {
        keyword: params.keyword || undefined,
        page,
        pageSize,
      },
    })
    .then((result) => normalizePage(result, page, pageSize));
}

export function getRectification(seqNo: string): Promise<RectifyView> {
  return httpClient.get<RectifyView>(
    `/api/v1/monitoring/runtime/rectifications/${encodeURIComponent(seqNo)}`,
  );
}

export function createRectification(body: RectifyRequest): Promise<RectifyView> {
  return httpClient.post<RectifyView>('/api/v1/monitoring/runtime/rectifications', body);
}

export function updateRectification(seqNo: string, body: RectifyRequest): Promise<RectifyView> {
  return httpClient.put<RectifyView>(
    `/api/v1/monitoring/runtime/rectifications/${encodeURIComponent(seqNo)}`,
    body,
  );
}

export function addRectificationDetail(
  seqNo: string,
  body: Record<string, unknown>,
): Promise<RectifyView> {
  return httpClient.post<RectifyView>(
    `/api/v1/monitoring/runtime/rectifications/${encodeURIComponent(seqNo)}/details`,
    body,
  );
}

export function listRemindEvents(
  params: {
    eventStatus?: string;
    remindUser?: string;
    remindDept?: string;
    keyword?: string;
  } = {},
): Promise<Array<Record<string, unknown>>> {
  return httpClient
    .get<Array<Record<string, unknown>>>('/api/v1/monitoring/runtime/reminds', {
      params: {
        eventStatus: params.eventStatus || undefined,
        remindUser: params.remindUser || undefined,
        remindDept: params.remindDept || undefined,
        keyword: params.keyword || undefined,
      },
    })
    .then((result) => normalizeList(result));
}

export function createRemindEvent(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  return httpClient.post<Record<string, unknown>>('/api/v1/monitoring/runtime/reminds', body);
}

export function listMonitorLogs(params: MonitorLogQuery = {}): Promise<PageResult<MonitorLogRow>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  return httpClient
    .get<PageResult<MonitorLogRow> | MonitorLogRow[]>('/api/v1/monitoring/runtime/logs', {
      params: {
        logDate: params.logDate || undefined,
        startDate: params.startDate || undefined,
        endDate: params.endDate || undefined,
        logLvl: params.logLvl || params.level || undefined,
        portfolioId: params.portfolioId || undefined,
        indId: params.indId || undefined,
        functionId: params.functionId || undefined,
        keyword: params.keyword || undefined,
        page,
        pageSize,
      },
    })
    .then((result) => normalizePage(result, page, pageSize));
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
