import { httpClient } from '@risk-platform/shared-ui';

export interface PerformancePageResult<T> {
  items: T[];
  records?: T[];
  total: number;
  pageNo: number;
  pageSize: number;
  hasMore?: boolean;
  [key: string]: unknown;
}

function normalizeList<T>(result: T[] | PerformancePageResult<T> | null | undefined): T[] {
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
  result: PerformancePageResult<T> | T[] | null | undefined,
  page: number,
  pageSize: number,
): PerformancePageResult<T> {
  if (!result) {
    return { items: [], total: 0, pageNo: page, pageSize, hasMore: false };
  }
  if (Array.isArray(result)) {
    return { items: result, total: result.length, pageNo: page, pageSize, hasMore: false };
  }
  const items = normalizeList(result);
  return {
    ...result,
    items,
    records: items,
    total: Number(result.total ?? items.length),
    pageNo: Number(result.pageNo ?? result.page ?? page),
    pageSize: Number(result.pageSize ?? pageSize),
  };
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

// ------------------------------------------------------------------ scale config

export interface ScaleConfigView {
  id?: number;
  userId?: string;
  configName?: string | null;
  intervalType?: string | null;
  thresholds?: string[];
  bucketingResult?: string[];
  thresholdsJson?: string | null;
  bucketingResultJson?: string | null;
  createUser?: string | null;
  createDept?: string | null;
  createTime?: string | null;
  updateUser?: string | null;
  updateTime?: string | null;
  [key: string]: unknown;
}

export function listScaleConfigs(userId?: string): Promise<ScaleConfigView[]> {
  return httpClient
    .get<ScaleConfigView[] | PerformancePageResult<ScaleConfigView>>(
      '/api/v1/performance/scale-configs',
      { params: { userId: userId || undefined } },
    )
    .then((result) => normalizeList(result));
}

export function createScaleConfig(body: Record<string, unknown>): Promise<ScaleConfigView> {
  return httpClient.post<ScaleConfigView>('/api/v1/performance/scale-configs', body);
}

export function updateScaleConfig(
  id: number,
  body: Record<string, unknown>,
): Promise<ScaleConfigView> {
  return httpClient.put<ScaleConfigView>(
    `/api/v1/performance/scale-configs/${encodeURIComponent(String(id))}`,
    body,
  );
}

export function deleteScaleConfig(id: number): Promise<Record<string, unknown>> {
  return httpClient.delete<Record<string, unknown>>(
    `/api/v1/performance/scale-configs/${encodeURIComponent(String(id))}`,
  );
}

// ------------------------------------------------------------------ competition group

export interface CompetitionGroupView {
  groupId?: string;
  groupName?: string | null;
  validDate?: string | null;
  return1M?: number | string | null;
  sharpeMedian1M?: number | string | null;
  calmarMedian1M?: number | string | null;
  [key: string]: unknown;
}

export interface CompetitionGroupFundView {
  secId?: string;
  secName?: string | null;
  portfolioName?: string | null;
  groupId?: string;
  groupName?: string | null;
  validDate?: string | null;
  return1M?: number | string | null;
  sharp1M?: number | string | null;
  karma1M?: number | string | null;
  [key: string]: unknown;
}

export interface CompetitionRankView {
  portId?: string;
  portName?: string | null;
  portfolioName?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  rank?: number | null;
  rankScore?: number | string | null;
  staticRank?: number | null;
  [key: string]: unknown;
}

export function listCompetitionGroups(
  params: { groupId?: string; keyword?: string; validDate?: string; page?: number; pageSize?: number } = {},
): Promise<PerformancePageResult<CompetitionGroupView>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  return httpClient
    .get<PerformancePageResult<CompetitionGroupView> | CompetitionGroupView[]>(
      '/api/v1/performance/competition-groups',
      {
        params: {
          groupId: params.groupId || undefined,
          keyword: params.keyword || undefined,
          validDate: params.validDate || undefined,
          page,
          pageSize,
        },
      },
    )
    .then((result) => normalizePage(result, page, pageSize));
}

export function listCompetitionGroupFunds(
  groupId: string,
  validDate?: string,
): Promise<CompetitionGroupFundView[]> {
  return httpClient
    .get<CompetitionGroupFundView[] | PerformancePageResult<CompetitionGroupFundView>>(
      `/api/v1/performance/competition-groups/${encodeURIComponent(groupId)}/funds`,
      { params: { validDate: validDate || undefined } },
    )
    .then((result) => normalizeList(result));
}

export function listCompetitionRanks(
  params: {
    portId?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<PerformancePageResult<CompetitionRankView>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  return httpClient
    .get<PerformancePageResult<CompetitionRankView> | CompetitionRankView[]>(
      '/api/v1/performance/competition-groups/ranks',
      {
        params: {
          portId: params.portId || undefined,
          startDate: params.startDate || undefined,
          endDate: params.endDate || undefined,
          page,
          pageSize,
        },
      },
    )
    .then((result) => normalizePage(result, page, pageSize));
}

// ------------------------------------------------------------------ win rate analysis

export interface WinRateSummaryView {
  portId?: string;
  bizDate?: string | null;
  portReturn1D?: number | string | null;
  portReturn1M?: number | string | null;
  portReturn3M?: number | string | null;
  portReturn1Y?: number | string | null;
  sharpe1M?: number | string | null;
  sharpe3M?: number | string | null;
  sharpRtioThis?: number | string | null;
  winRate1M?: number | string | null;
  winRateTic?: number | string | null;
  nav?: number | string | null;
  maxDrawdown1M?: number | string | null;
  [key: string]: unknown;
}

export interface WinRateTimeseriesPoint {
  validDate?: string;
  nav?: number | string | null;
  portReturn1D?: number | string | null;
  maxDrawdown1M?: number | string | null;
  winRate1M?: number | string | null;
  sharpe1M?: number | string | null;
  [key: string]: unknown;
}

export interface WinRateMetricView {
  portId?: string;
  validDate?: string;
  portReturn1M?: number | string | null;
  winRate1M?: number | string | null;
  winRate3M?: number | string | null;
  winRateTic?: number | string | null;
  sharpe1M?: number | string | null;
  semivar1M?: number | string | null;
  maxDrawdown1M?: number | string | null;
  [key: string]: unknown;
}

export function fetchWinRateSummary(
  params: { portIds?: string; portId?: string; bizDate?: string } = {},
): Promise<WinRateSummaryView[]> {
  return httpClient
    .get<WinRateSummaryView[] | PerformancePageResult<WinRateSummaryView>>(
      '/api/v1/performance/winrate/summary',
      {
        params: {
          portIds: params.portIds || params.portId || undefined,
          portId: params.portId || undefined,
          bizDate: params.bizDate || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function fetchWinRateTimeseries(
  params: { portId: string; startDate?: string; endDate?: string },
): Promise<WinRateTimeseriesPoint[]> {
  return httpClient
    .get<WinRateTimeseriesPoint[] | PerformancePageResult<WinRateTimeseriesPoint>>(
      '/api/v1/performance/winrate/timeseries',
      {
        params: {
          portId: params.portId,
          startDate: params.startDate || undefined,
          endDate: params.endDate || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function fetchWinRateMetrics(
  params: {
    portIds?: string;
    portId?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<PerformancePageResult<WinRateMetricView>> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  return httpClient
    .get<PerformancePageResult<WinRateMetricView> | WinRateMetricView[]>(
      '/api/v1/performance/winrate/metrics',
      {
        params: {
          portIds: params.portIds || params.portId || undefined,
          portId: params.portId || undefined,
          startDate: params.startDate || undefined,
          endDate: params.endDate || undefined,
          page,
          pageSize,
        },
      },
    )
    .then((result) => normalizePage(result, page, pageSize));
}

// ------------------------------------------------------------------ attribution

export interface BrinsonPortfolioRow {
  portId?: string;
  portName?: string | null;
  benchmarkId?: string;
  benchmarkName?: string | null;
  portReturn?: number | string | null;
  benchmarkReturn?: number | string | null;
  alphaReturn?: number | string | null;
  arReturn?: number | string | null;
  srReturn?: number | string | null;
  crossReturn?: number | string | null;
  [key: string]: unknown;
}

export interface BrinsonSectorRow {
  sectorId?: string;
  sectorName?: string | null;
  sectorPortW?: number | string | null;
  sectorBenchmarkW?: number | string | null;
  alphaReturn?: number | string | null;
  arReturn?: number | string | null;
  srReturn?: number | string | null;
  crossReturn?: number | string | null;
  carinoRatio?: number | string | null;
  [key: string]: unknown;
}

export interface BrinsonResponse {
  portId?: string;
  startDate?: string;
  endDate?: string;
  portfolio?: BrinsonPortfolioRow[];
  sector?: BrinsonSectorRow[];
  models?: Record<string, Array<Record<string, unknown>>>;
  [key: string]: unknown;
}

export interface CampisiPortfolioRow {
  portId?: string;
  portName?: string | null;
  intIncome?: number | string | null;
  pxXy?: number | string | null;
  jgslXy?: number | string | null;
  zbld?: number | string | null;
  gzqxXy?: number | string | null;
  qiXy?: number | string | null;
  lcXy?: number | string | null;
  totalIncome?: number | string | null;
  totalRevenuePer?: number | string | null;
  [key: string]: unknown;
}

export interface CampisiResponse {
  portId?: string;
  startDate?: string;
  endDate?: string;
  portfolio?: CampisiPortfolioRow[];
  bond?: Array<Record<string, unknown>>;
  pierce?: Array<Record<string, unknown>>;
  attributionAnalysis?: Array<Record<string, unknown>>;
  items?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface AssetAllocationRow {
  portId?: string;
  validDate?: string;
  fullMvZq?: number | string | null;
  totalAssetRatioZq?: number | string | null;
  fullMvGmjj?: number | string | null;
  totalAssetRatioGmjj?: number | string | null;
  totalAssetRatioQyltz?: number | string | null;
  [key: string]: unknown;
}

export interface AssetContributionRow {
  portId?: string;
  validDate?: string;
  conReturnPort?: number | string | null;
  conReturnQyzq?: number | string | null;
  conReturnLlz?: number | string | null;
  conReturnGmjj?: number | string | null;
  conReturnPtg?: number | string | null;
  conReturnQt?: number | string | null;
  [key: string]: unknown;
}

export interface AssetContributionResponse {
  portId?: string;
  bizDate?: string;
  assetAllocation?: AssetAllocationRow[];
  contribution?: AssetContributionRow[];
  [key: string]: unknown;
}

export interface CampisiMappingView {
  fcType?: string | null;
  level1ModuleCode?: string | null;
  level2SectionName?: string | null;
  level2ModuleCode?: string | null;
  rateClass?: string | null;
  decisionRules?: string;
  yieldName?: string | null;
  yieldCode?: string | null;
  noRiskYieldName?: string | null;
  noRiskYieldCode?: string | null;
  level1SectionName?: string | null;
  [key: string]: unknown;
}

export function fetchBrinson(
  params: { portId: string; startDate?: string; endDate?: string },
): Promise<BrinsonResponse> {
  return httpClient.get<BrinsonResponse>('/api/v1/performance/attribution/brinson', {
    params: {
      portId: params.portId,
      startDate: params.startDate || undefined,
      endDate: params.endDate || undefined,
    },
  });
}

export function fetchCampisi(
  params: { portId: string; startDate?: string; endDate?: string },
): Promise<CampisiResponse> {
  return httpClient.get<CampisiResponse>('/api/v1/performance/attribution/campisi', {
    params: {
      portId: params.portId,
      startDate: params.startDate || undefined,
      endDate: params.endDate || undefined,
    },
  });
}

export function fetchContributions(
  params: { portId: string; bizDate?: string },
): Promise<AssetContributionResponse> {
  return httpClient.get<AssetContributionResponse>('/api/v1/performance/attribution/contributions', {
    params: {
      portId: params.portId,
      bizDate: params.bizDate || undefined,
    },
  });
}

export function listCampisiMappings(
  params: { keyword?: string; fcType?: string } = {},
): Promise<CampisiMappingView[]> {
  return httpClient
    .get<CampisiMappingView[] | PerformancePageResult<CampisiMappingView>>(
      '/api/v1/performance/attribution/campisi-mappings',
      {
        params: {
          keyword: params.keyword || undefined,
          fcType: params.fcType || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function createCampisiMapping(
  body: Record<string, unknown>,
): Promise<CampisiMappingView> {
  return httpClient.post<CampisiMappingView>(
    '/api/v1/performance/attribution/campisi-mappings',
    body,
  );
}

export function updateCampisiMapping(
  decisionRules: string,
  body: Record<string, unknown>,
): Promise<CampisiMappingView> {
  return httpClient.put<CampisiMappingView>(
    `/api/v1/performance/attribution/campisi-mappings/${encodeURIComponent(decisionRules)}`,
    body,
  );
}

export function deleteCampisiMapping(decisionRules: string): Promise<Record<string, unknown>> {
  return httpClient.delete<Record<string, unknown>>(
    `/api/v1/performance/attribution/campisi-mappings/${encodeURIComponent(decisionRules)}`,
  );
}

export function recalculateAttribution(
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  return httpClient.post<Record<string, unknown>>(
    '/api/v1/performance/attribution/recalculate',
    body,
  );
}

// ------------------------------------------------------------------ portfolio report

export interface ReportPanelView {
  panelId?: string;
  panelName?: string;
  panelType?: string | null;
  panelClassify?: string | null;
  content?: string | null;
  relateId?: string | null;
  createUser?: string | null;
  createTime?: string | null;
  [key: string]: unknown;
}

export interface ReportHistoryView {
  reportId?: string;
  panelId?: string;
  reportName?: string | null;
  content?: string | null;
  remark?: string | null;
  createUser?: string | null;
  createTime?: string | null;
  [key: string]: unknown;
}

export interface ReportComplianceView {
  id?: string;
  reportName?: string | null;
  reportType?: string | null;
  reportContent?: string | null;
  createUser?: string | null;
  createTime?: string | null;
  [key: string]: unknown;
}

export interface ReportCardView {
  cardId?: string;
  cardName?: string;
  cardType1?: string | null;
  cardType2?: string | null;
  [key: string]: unknown;
}

export interface ReportCommentView {
  seqNo?: string;
  reportId?: string;
  cardId?: string | null;
  cardProp?: string;
  comment?: string | null;
  createUser?: string | null;
  createTime?: string | null;
  [key: string]: unknown;
}

export interface ReportTemplateView {
  id?: string;
  templateName?: string | null;
  templateType?: string;
  templatePurpose?: string;
  version?: number | null;
  tmCreater?: string | null;
  tmCreateTime?: string | null;
  [key: string]: unknown;
}

export interface ReportCollectionView {
  id?: string;
  panelId?: string;
  collectOrder?: number | null;
  isDefault?: string | null;
  tmCreater?: string | null;
  [key: string]: unknown;
}

export function listReportPanels(
  params: { panelType?: string; panelClassify?: string; keyword?: string } = {},
): Promise<ReportPanelView[]> {
  return httpClient
    .get<ReportPanelView[] | PerformancePageResult<ReportPanelView>>(
      '/api/v1/performance/reports/panels',
      {
        params: {
          panelType: params.panelType || undefined,
          panelClassify: params.panelClassify || undefined,
          keyword: params.keyword || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function createReportPanel(body: Record<string, unknown>): Promise<ReportPanelView> {
  return httpClient.post<ReportPanelView>('/api/v1/performance/reports/panels', body);
}

export function updateReportPanel(
  panelId: string,
  body: Record<string, unknown>,
): Promise<ReportPanelView> {
  return httpClient.put<ReportPanelView>(
    `/api/v1/performance/reports/panels/${encodeURIComponent(panelId)}`,
    body,
  );
}

export function deleteReportPanel(panelId: string): Promise<Record<string, unknown>> {
  return httpClient.delete<Record<string, unknown>>(
    `/api/v1/performance/reports/panels/${encodeURIComponent(panelId)}`,
  );
}

export function listReportHistories(
  params: { panelId?: string; reportId?: string } = {},
): Promise<ReportHistoryView[]> {
  return httpClient
    .get<ReportHistoryView[] | PerformancePageResult<ReportHistoryView>>(
      '/api/v1/performance/reports/histories',
      {
        params: {
          panelId: params.panelId || undefined,
          reportId: params.reportId || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function createReportHistory(body: Record<string, unknown>): Promise<ReportHistoryView> {
  return httpClient.post<ReportHistoryView>('/api/v1/performance/reports/histories', body);
}

export function deleteReportHistory(
  reportId: string,
  panelId: string,
): Promise<Record<string, unknown>> {
  return httpClient.delete<Record<string, unknown>>(
    `/api/v1/performance/reports/histories/${encodeURIComponent(reportId)}/${encodeURIComponent(panelId)}`,
  );
}

export function fetchReportCompliance(hisId: string): Promise<ReportComplianceView[]> {
  return httpClient
    .get<ReportComplianceView[] | PerformancePageResult<ReportComplianceView>>(
      `/api/v1/performance/reports/histories/${encodeURIComponent(hisId)}/compliance`,
    )
    .then((result) => normalizeList(result));
}

export function listReportCards(
  params: { cardType1?: string; keyword?: string } = {},
): Promise<ReportCardView[]> {
  return httpClient
    .get<ReportCardView[] | PerformancePageResult<ReportCardView>>(
      '/api/v1/performance/reports/cards',
      {
        params: {
          cardType1: params.cardType1 || undefined,
          keyword: params.keyword || undefined,
        },
      },
    )
    .then((result) => normalizeList(result));
}

export function listReportComments(
  cardId: string,
  reportId?: string,
): Promise<ReportCommentView[]> {
  return httpClient
    .get<ReportCommentView[] | PerformancePageResult<ReportCommentView>>(
      `/api/v1/performance/reports/cards/${encodeURIComponent(cardId)}/comments`,
      { params: { reportId: reportId || undefined } },
    )
    .then((result) => normalizeList(result));
}

export function createReportComment(
  cardId: string,
  body: Record<string, unknown>,
): Promise<ReportCommentView> {
  return httpClient.post<ReportCommentView>(
    `/api/v1/performance/reports/cards/${encodeURIComponent(cardId)}/comments`,
    body,
  );
}

export function listReportTemplates(templateType?: string): Promise<ReportTemplateView[]> {
  return httpClient
    .get<ReportTemplateView[] | PerformancePageResult<ReportTemplateView>>(
      '/api/v1/performance/reports/templates',
      { params: { templateType: templateType || undefined } },
    )
    .then((result) => normalizeList(result));
}

export function listReportCollections(params: { panelId?: string } = {}): Promise<ReportCollectionView[]> {
  return httpClient
    .get<ReportCollectionView[] | PerformancePageResult<ReportCollectionView>>(
      '/api/v1/performance/reports/collections',
      { params: { panelId: params.panelId || undefined } },
    )
    .then((result) => normalizeList(result));
}

export function createReportCollection(
  body: Record<string, unknown>,
): Promise<ReportCollectionView> {
  return httpClient.post<ReportCollectionView>('/api/v1/performance/reports/collections', body);
}

export function deleteReportCollection(id: string): Promise<Record<string, unknown>> {
  return httpClient.delete<Record<string, unknown>>(
    `/api/v1/performance/reports/collections/${encodeURIComponent(id)}`,
  );
}

export function submitReportExport(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  return httpClient.post<Record<string, unknown>>('/api/v1/performance/reports/exports', body);
}

// ------------------------------------------------------------------ report HTML safety

const ALLOWED_TAGS = new Set([
  'p',
  'div',
  'span',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'pre',
  'code',
  'section',
  'article',
  'header',
  'footer',
]);

const DROP_CONTENT_TAGS = [
  'script',
  'style',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'svg',
  'math',
  'noscript',
  'template',
  'textarea',
  'title',
  'xmp',
  'plaintext',
  'canvas',
  'audio',
  'video',
  'source',
  'track',
  'head',
  'meta',
  'link',
  'base',
];

const ALLOWED_ATTRS = new Set(['title']);

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_match, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function findTagEnd(html: string, start: number): number {
  let quote = '';
  for (let index = start; index < html.length; index += 1) {
    const char = html[index];
    if (quote) {
      if (char === quote) {
        quote = '';
      }
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '>') {
      return index;
    }
  }
  return -1;
}

function skipDroppedContent(html: string, from: number, tagName: string): number {
  const lower = html.toLowerCase();
  const needle = `</${tagName}`;
  let searchFrom = from;
  while (searchFrom < html.length) {
    const closeStart = lower.indexOf(needle, searchFrom);
    if (closeStart < 0) {
      return html.length;
    }
    const afterName = closeStart + needle.length;
    const after = html[afterName];
    if (after === '>' || after === '/' || /\s/.test(after ?? '')) {
      const closeEnd = html.indexOf('>', afterName);
      return closeEnd < 0 ? html.length : closeEnd + 1;
    }
    searchFrom = afterName;
  }
  return html.length;
}

function parseAttributes(raw: string): string[] {
  const result: string[] = [];
  let index = 0;
  while (index < raw.length) {
    while (index < raw.length && /\s/.test(raw[index])) {
      index += 1;
    }
    if (index >= raw.length) {
      break;
    }
    const nameStart = index;
    while (index < raw.length && !/[\s=/]/.test(raw[index])) {
      index += 1;
    }
    const name = raw.slice(nameStart, index).toLowerCase();
    while (index < raw.length && /\s/.test(raw[index])) {
      index += 1;
    }
    let value = '';
    if (raw[index] === '=') {
      index += 1;
      while (index < raw.length && /\s/.test(raw[index])) {
        index += 1;
      }
      if (raw[index] === '"' || raw[index] === "'") {
        const quote = raw[index];
        index += 1;
        const valueStart = index;
        while (index < raw.length && raw[index] !== quote) {
          index += 1;
        }
        value = raw.slice(valueStart, index);
        if (raw[index] === quote) {
          index += 1;
        }
      } else {
        const valueStart = index;
        while (index < raw.length && !/\s/.test(raw[index])) {
          index += 1;
        }
        value = raw.slice(valueStart, index);
      }
    }
    if (name && ALLOWED_ATTRS.has(name) && !name.startsWith('on')) {
      result.push(`${name}="${escapeAttr(decodeEntities(value))}"`);
    }
  }
  return result;
}

/**
 * Whitelist HTML sanitizer mirroring the server-side rules. Dangerous elements
 * (`script`, `iframe`, `object`, `style`, ...) with their content, `on*` attributes
 * and all non-whitelisted attributes/protocols are removed; safe structural tags are
 * preserved.
 */
export function sanitizeReportHtml(raw: string | null | undefined): string {
  if (!raw) {
    return '';
  }
  const html = String(raw);
  let output = '';
  let index = 0;
  while (index < html.length) {
    const char = html[index];
    if (char !== '<') {
      output += char;
      index += 1;
      continue;
    }
    if (html.startsWith('<!--', index)) {
      const end = html.indexOf('-->', index + 4);
      index = end < 0 ? html.length : end + 3;
      continue;
    }
    const next = html[index + 1];
    if (!next || !/[A-Za-z/!?]/.test(next)) {
      output += '&lt;';
      index += 1;
      continue;
    }
    const tagEnd = findTagEnd(html, index + 1);
    if (tagEnd < 0) {
      break;
    }
    const token = html.slice(index + 1, tagEnd);
    index = tagEnd + 1;
    const trimmed = token.trim();
    const closing = trimmed.startsWith('/');
    const body = closing ? trimmed.slice(1).trim() : trimmed;
    const nameMatch = /^[A-Za-z0-9:_-]+/.exec(body);
    const tagName = (nameMatch?.[0] ?? '').toLowerCase();
    if (!tagName) {
      continue;
    }
    if (DROP_CONTENT_TAGS.includes(tagName)) {
      if (!closing) {
        index = skipDroppedContent(html, index, tagName);
      }
      continue;
    }
    if (!ALLOWED_TAGS.has(tagName)) {
      continue;
    }
    if (closing) {
      output += `</${tagName}>`;
      continue;
    }
    const attributes = parseAttributes(body.slice(nameMatch?.[0]?.length ?? 0));
    output += `<${tagName}${attributes.length > 0 ? ' ' + attributes.join(' ') : ''}>`;
  }
  return output;
}

/**
 * Converts report HTML into a safe plain-text preview. Never returns executable
 * markup, so pages can render it with regular text interpolation (no `v-html`).
 */
export function toSafePreviewText(raw: string | null | undefined): string {
  const sanitized = sanitizeReportHtml(raw);
  if (!sanitized) {
    return '';
  }
  const withBreaks = sanitized
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote|pre|section|article)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ');
  return decodeEntities(withBreaks)
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n');
}
