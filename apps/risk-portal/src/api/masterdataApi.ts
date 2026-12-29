import { httpClient } from '@risk-platform/shared-ui';

export interface PageResult<T> {
  items: T[];
  records?: T[];
  total: number;
  pageNo: number;
  pageSize: number;
  hasMore: boolean;
}

export interface PageQuery {
  page?: number;
  pageSize?: number;
}

export function pageItems<T>(result: PageResult<T> | null | undefined): T[] {
  if (!result) {
    return [];
  }
  if (Array.isArray(result.items)) {
    return result.items;
  }
  if (Array.isArray(result.records)) {
    return result.records;
  }
  return [];
}

// ------------------------------------------------------------------ portfolios

export interface PortfolioView {
  portId: string;
  portName: string | null;
  portRe?: string | null;
  ccy?: string | null;
  investType?: string | null;
  portType?: string | null;
  managers?: string | null;
  riskLevel?: string | null;
  vdate?: string | null;
  mdate?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  agency?: string[] | null;
  saleArea?: string[] | null;
  assistManagers?: string[] | null;
  initNetAsset?: number | string | null;
  conBenchmark?: string | null;
  conBenchmarkUp?: string | null;
  conBenchmarkDown?: string | null;
  conBenchmarkDownLegacy?: number | string | null;
  portSeries?: string | null;
  parentPortId?: string | null;
  caledarType?: string | null;
  spvInRategy?: string | null;
  brandType?: string | null;
  productType?: string | null;
  productDetailType?: string | null;
  productForm?: string | null;
  evaluateProvidingFrequency?: string | null;
  cashManagement?: string | null;
  warehouseConstruction?: string | null;
  singleInvestment?: string | null;
  createUser?: string | null;
  createTime?: string | null;
  updateUser?: string | null;
  updateTime?: string | null;
}

export type PortfolioRequest = Partial<Omit<PortfolioView, 'createTime' | 'updateTime'>> &
  Record<string, unknown>;

export interface PortfolioOption {
  portId: string;
  portName: string | null;
}

export interface PortfolioQuery extends PageQuery {
  keyword?: string;
  bizDate?: string;
}

export function listPortfolios(params: PortfolioQuery = {}): Promise<PageResult<PortfolioView>> {
  return httpClient.get<PageResult<PortfolioView>>('/api/v1/md/portfolios', {
    params: {
      keyword: params.keyword || undefined,
      bizDate: params.bizDate || undefined,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20,
    },
  });
}

export function getPortfolio(portId: string, bizDate?: string): Promise<PortfolioView> {
  return httpClient.get<PortfolioView>(`/api/v1/md/portfolios/${encodeURIComponent(portId)}`, {
    params: { bizDate: bizDate || undefined },
  });
}

export function listPortfolioOptions(): Promise<PortfolioOption[]> {
  return httpClient.get<PortfolioOption[]>('/api/v1/md/portfolios/options');
}

export function createPortfolio(body: PortfolioRequest): Promise<PortfolioView> {
  return httpClient.post<PortfolioView>('/api/v1/md/portfolios', body);
}

export function updatePortfolio(portId: string, body: PortfolioRequest): Promise<PortfolioView> {
  return httpClient.put<PortfolioView>(
    `/api/v1/md/portfolios/${encodeURIComponent(portId)}`,
    body,
  );
}

export function deletePortfolio(
  portId: string,
  bizDate?: string,
): Promise<Record<string, unknown>> {
  return httpClient.delete<Record<string, unknown>>(
    `/api/v1/md/portfolios/${encodeURIComponent(portId)}`,
    { params: { bizDate: bizDate || undefined } },
  );
}

// ------------------------------------------------------------------ assets

export interface AssetView {
  secId: string;
  secName: string | null;
  secAbbr?: string | null;
  secType?: string | null;
  secType2?: string | null;
  secType3?: string | null;
  ccy?: string | null;
  customerName?: string | null;
  tradeMarket?: string | null;
  riskRating?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  vdate?: string | null;
  mdate?: string | null;
  marketId?: string | null;
  externalId?: string | null;
  datasourceType?: string | null;
  openType?: string | null;
  board?: string | null;
  ouponSpecies?: string | null;
  stoctInvestNature?: string | null;
  chengTouElvel?: string | null;
  chengTouFalg?: string | null;
  colRate?: number | string | null;
  repoInitialDate?: string | null;
  repoDueDate?: string | null;
  isModify?: string | null;
  createUser?: string | null;
  createTime?: string | null;
  updateUser?: string | null;
  updateTime?: string | null;
}

export type AssetRequest = Partial<Omit<AssetView, 'createTime' | 'updateTime'>> &
  Record<string, unknown>;

export interface AssetQuery extends PageQuery {
  keyword?: string;
}

export interface RedemptionRow {
  seqNo: string;
  secId?: string | null;
  openType?: string | null;
  raiseStartDate?: string | null;
  raiseEndDate?: string | null;
  vdate?: string | null;
  tropFundNextOpenDate?: string | null;
  inputType?: string | null;
  createUser?: string | null;
  createTime?: string | null;
  updateUser?: string | null;
  updateTime?: string | null;
}

export interface RedemptionRequest {
  seqNo?: string;
  openType?: string;
  raiseStartDate?: string;
  raiseEndDate?: string;
  vdate?: string;
  tropFundNextOpenDate?: string;
  inputType?: string;
}

export function listAssets(params: AssetQuery = {}): Promise<PageResult<AssetView>> {
  return httpClient.get<PageResult<AssetView>>('/api/v1/md/assets', {
    params: {
      keyword: params.keyword || undefined,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20,
    },
  });
}

export function getAsset(secId: string, bizDate?: string): Promise<AssetView> {
  return httpClient.get<AssetView>(`/api/v1/md/assets/${encodeURIComponent(secId)}`, {
    params: { bizDate: bizDate || undefined },
  });
}

export function createAsset(body: AssetRequest): Promise<AssetView> {
  return httpClient.post<AssetView>('/api/v1/md/assets', body);
}

export function updateAsset(secId: string, body: AssetRequest): Promise<AssetView> {
  return httpClient.put<AssetView>(`/api/v1/md/assets/${encodeURIComponent(secId)}`, body);
}

export function deleteAsset(secId: string, bizDate?: string): Promise<Record<string, unknown>> {
  return httpClient.delete<Record<string, unknown>>(
    `/api/v1/md/assets/${encodeURIComponent(secId)}`,
    { params: { bizDate: bizDate || undefined } },
  );
}

export function listAssetRedemptions(secId: string): Promise<RedemptionRow[]> {
  return httpClient.get<RedemptionRow[]>(
    `/api/v1/md/assets/${encodeURIComponent(secId)}/redemptions`,
  );
}

export function addAssetRedemption(
  secId: string,
  body: RedemptionRequest,
): Promise<RedemptionRow[]> {
  return httpClient.post<RedemptionRow[]>(
    `/api/v1/md/assets/${encodeURIComponent(secId)}/redemptions`,
    body,
  );
}

// ------------------------------------------------------------------ classes

export interface ClassNodeView {
  code: string;
  parentCode?: string | null;
  name: string;
  typeCode?: number | null;
  level?: number | null;
  orderNo?: number | null;
  active?: boolean;
  children?: ClassNodeView[];
}

export interface ClassNodeRequest {
  code?: string;
  parentCode?: string | null;
  name?: string;
  typeCode?: number | null;
  level?: number | null;
  orderNo?: number | null;
  active?: boolean;
}

export interface ClassRuleView {
  ruleCode: string;
  classCode?: string | null;
  ruleType?: string | null;
  fieldCode?: string | null;
  mtdCode?: string | null;
  mtdParams?: string | null;
  ruleOrder?: number | null;
  ruleTitle?: string | null;
  groupId?: string | null;
}

export interface ClassRulesView {
  classCode: string;
  rules: ClassRuleView[];
  ruleLogic?: string | null;
  ruleMapedLogic?: string | null;
  sqlText?: string | null;
  topClassCode?: string | null;
  btnClassCode?: string | null;
  typeNames?: string | null;
}

export interface ClassRuleRequest {
  ruleCode?: string;
  ruleType?: string;
  fieldCode?: string;
  mtdCode?: string;
  mtdParams?: string;
  ruleOrder?: number;
  ruleTitle?: string;
  groupId?: string;
}

export interface RuleUpdateRequest {
  rules: ClassRuleRequest[];
  ruleLogic?: string;
  ruleMapedLogic?: string;
  sqlText?: string;
  topClassCode?: string;
  btnClassCode?: string;
  typeNames?: string;
}

export interface ClassInfoMapRow {
  [key: string]: unknown;
}

export interface DataRoleRow {
  [key: string]: unknown;
}

export interface DataUserRow {
  [key: string]: unknown;
}

export interface ReportMapRow {
  [key: string]: unknown;
}

export interface FieldMapperRow {
  tableCode?: string | null;
  fieldCode?: string | null;
  [key: string]: unknown;
}

export interface ClassMappingsView {
  classCode: string;
  infoMaps: ClassInfoMapRow[];
  dataRoles: DataRoleRow[];
  dataUsers: DataUserRow[];
  reportMaps: ReportMapRow[];
  fieldMappers: FieldMapperRow[];
}

export function getClassTree(rootCode?: string): Promise<ClassNodeView[]> {
  return httpClient.get<ClassNodeView[]>('/api/v1/md/classes/tree', {
    params: { rootCode: rootCode || undefined },
  });
}

export function createClass(body: ClassNodeRequest): Promise<ClassNodeView> {
  return httpClient.post<ClassNodeView>('/api/v1/md/classes', body);
}

export function updateClass(code: string, body: ClassNodeRequest): Promise<ClassNodeView> {
  return httpClient.put<ClassNodeView>(`/api/v1/md/classes/${encodeURIComponent(code)}`, body);
}

export function deleteClass(code: string): Promise<Record<string, unknown>> {
  return httpClient.delete<Record<string, unknown>>(
    `/api/v1/md/classes/${encodeURIComponent(code)}`,
  );
}

export function getClassRules(code: string): Promise<ClassRulesView> {
  return httpClient.get<ClassRulesView>(`/api/v1/md/classes/${encodeURIComponent(code)}/rules`);
}

export function saveClassRules(code: string, body: RuleUpdateRequest): Promise<ClassRulesView> {
  return httpClient.put<ClassRulesView>(
    `/api/v1/md/classes/${encodeURIComponent(code)}/rules`,
    body,
  );
}

export function getClassMappings(code: string, userId?: string): Promise<ClassMappingsView> {
  return httpClient.get<ClassMappingsView>(
    `/api/v1/md/classes/${encodeURIComponent(code)}/mappings`,
    { params: { userId: userId || undefined } },
  );
}

export function getFieldMappers(tableCode?: string): Promise<FieldMapperRow[]> {
  return httpClient.get<FieldMapperRow[]>('/api/v1/md/classes/field-mappers', {
    params: { tableCode: tableCode || undefined },
  });
}

// ------------------------------------------------------------------ labels

export interface LabelView {
  labelId: string;
  labelName: string;
  labelDesc?: string | null;
  labelType?: string | null;
  labelSourceTable?: string | null;
  dynamic?: boolean;
  sortOrder?: number | null;
  dateDim?: string | null;
}

export interface LabelRequest {
  labelId?: string;
  labelName?: string;
  labelDesc?: string | null;
  labelType?: string | null;
  labelSourceTable?: string | null;
  dynamic?: boolean;
  sortOrder?: number | null;
  dateDim?: string | null;
  labelGroupNo?: string | null;
}

export interface BatchAssignRequest {
  labelIds: string[];
  labelGroupNo?: string;
  labelType?: string;
  dynamic?: boolean;
  labelDesc?: string;
  sortOrder?: number | null;
  dateDim?: string;
  labelSourceTable?: string;
}

export interface LabelQuery extends PageQuery {
  keyword?: string;
}

export interface LabelAttrCfgRow {
  [key: string]: unknown;
}

export interface LabelParamRow {
  [key: string]: unknown;
}

export interface LabelParamCtrlRow {
  [key: string]: unknown;
}

export interface LabelSatFieldRow {
  [key: string]: unknown;
}

export interface LabelAttributesView {
  labelId: string;
  attrConfigs: LabelAttrCfgRow[];
  params: LabelParamRow[];
  paramControls: LabelParamCtrlRow[];
  satFields: LabelSatFieldRow[];
}

export function listLabels(params: LabelQuery = {}): Promise<PageResult<LabelView>> {
  return httpClient.get<PageResult<LabelView>>('/api/v1/md/labels', {
    params: {
      keyword: params.keyword || undefined,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20,
    },
  });
}

export function createLabel(body: LabelRequest): Promise<LabelView> {
  return httpClient.post<LabelView>('/api/v1/md/labels', body);
}

export function updateLabel(labelId: string, body: LabelRequest): Promise<LabelView> {
  return httpClient.put<LabelView>(`/api/v1/md/labels/${encodeURIComponent(labelId)}`, body);
}

export function deleteLabel(labelId: string): Promise<Record<string, unknown>> {
  return httpClient.delete<Record<string, unknown>>(
    `/api/v1/md/labels/${encodeURIComponent(labelId)}`,
  );
}

export function batchAssignLabels(body: BatchAssignRequest): Promise<LabelView[]> {
  return httpClient.post<LabelView[]>('/api/v1/md/labels/batch-assign', body);
}

export function getLabelAttributes(
  labelId: string,
  busType?: string,
): Promise<LabelAttributesView> {
  return httpClient.get<LabelAttributesView>(
    `/api/v1/md/labels/${encodeURIComponent(labelId)}/attributes`,
    { params: { busType: busType || undefined } },
  );
}

// ------------------------------------------------------------------ benchmarks & curves

export interface BenchmarkSchemeView {
  seqno: string;
  schemeName: string | null;
  classCode?: string | null;
  effectiveDate?: string | null;
  effectFlag?: boolean | null;
  createUser?: string | null;
  createTime?: string | null;
  updateUser?: string | null;
  updateTime?: string | null;
}

export interface BenchmarkSchemeRequest {
  seqno?: string;
  schemeName?: string;
  classCode?: string | null;
  effectiveDate?: string | null;
  effectFlag?: boolean;
}

export interface CurveRow {
  curveId: string;
  curveName: string | null;
  curveVariety?: string | null;
  effectFlag?: string | null;
  remark?: string | null;
  inputType?: string | null;
  createUser?: string | null;
  createTime?: string | null;
  updateUser?: string | null;
  updateTime?: string | null;
}

export interface CurveQuoteRow {
  curveId: string;
  kPoint?: number | string | null;
  validDate?: string | null;
  invalidDate?: string | null;
  yield?: number | string | null;
  nPoint?: number | string | null;
  effectFlag?: string | null;
  remark?: string | null;
  inputType?: string | null;
  datasourceType?: string | null;
  intCurveType?: string | null;
}

export function listBenchmarkSchemes(keyword?: string): Promise<BenchmarkSchemeView[]> {
  return httpClient.get<BenchmarkSchemeView[]>('/api/v1/md/benchmarks/schemes', {
    params: { keyword: keyword || undefined },
  });
}

export function getBenchmarkScheme(seqno: string): Promise<BenchmarkSchemeView> {
  return httpClient.get<BenchmarkSchemeView>(
    `/api/v1/md/benchmarks/schemes/${encodeURIComponent(seqno)}`,
  );
}

export function createBenchmarkScheme(
  body: BenchmarkSchemeRequest,
): Promise<BenchmarkSchemeView> {
  return httpClient.post<BenchmarkSchemeView>('/api/v1/md/benchmarks/schemes', body);
}

export function updateBenchmarkScheme(
  seqno: string,
  body: BenchmarkSchemeRequest,
): Promise<BenchmarkSchemeView> {
  return httpClient.put<BenchmarkSchemeView>(
    `/api/v1/md/benchmarks/schemes/${encodeURIComponent(seqno)}`,
    body,
  );
}

export function listCurves(keyword?: string): Promise<CurveRow[]> {
  return httpClient.get<CurveRow[]>('/api/v1/md/curves', {
    params: { keyword: keyword || undefined },
  });
}

export function listCurveQuotes(
  curveId: string,
  params: { startDate?: string; endDate?: string } = {},
): Promise<CurveQuoteRow[]> {
  return httpClient.get<CurveQuoteRow[]>(
    `/api/v1/md/curves/${encodeURIComponent(curveId)}/quotes`,
    {
      params: {
        startDate: params.startDate || undefined,
        endDate: params.endDate || undefined,
      },
    },
  );
}

// ------------------------------------------------------------------ integration

export interface AsyncReceipt {
  taskId: string;
  state?: string;
  [key: string]: unknown;
}

export interface ImportError {
  rowNo: number;
  field: string;
  reason: string;
}

export interface ImportResult {
  success: boolean;
  totalRows: number;
  successRows: number;
  failedRows: number;
  importedPortIds: string[];
  errors: ImportError[];
}

export interface PyExportRequest {
  resource: string;
  exportName?: string;
  fileType?: string;
  apiCallType?: string;
  paramMaps?: Record<string, unknown>;
  param?: Record<string, unknown>;
  startrow?: number;
  rownum?: number;
  columns?: unknown;
  [key: string]: unknown;
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { Accept: '*/*' };
  const token = httpClient.authTokenStore.getAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function triggerBrowserDownload(blob: Blob, fileName: string): void {
  if (typeof document === 'undefined') {
    return;
  }
  const maybeUrl = typeof URL !== 'undefined' ? URL : undefined;
  if (!maybeUrl || typeof maybeUrl.createObjectURL !== 'function') {
    return;
  }
  const url = maybeUrl.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  maybeUrl.revokeObjectURL(url);
}

export async function downloadPortfolioImportTemplate(): Promise<void> {
  const response = await fetch('/api/v1/integration/portfolios/import-template', {
    method: 'GET',
    headers: authHeaders(),
    credentials: 'include',
  });
  if (!response.ok) {
    throw new Error(`模板下载失败（HTTP ${response.status}）`);
  }
  const blob = await response.blob();
  triggerBrowserDownload(blob, '产品基本信息导入模板.xlsx');
}

export function importPortfolios(file: File): Promise<ImportResult> {
  const formData = new FormData();
  formData.append('file', file);
  return httpClient.post<ImportResult>('/api/v1/integration/portfolios/import', formData);
}

export function submitPyExport(body: PyExportRequest): Promise<AsyncReceipt> {
  return httpClient.post<AsyncReceipt>('/api/v1/integration/exports/py', body);
}

export function submitItbExport(body: PyExportRequest): Promise<AsyncReceipt> {
  return httpClient.post<AsyncReceipt>('/api/v1/integration/exports/itb', body);
}

export interface ErrorDisplay {
  code: string;
  message: string;
  traceId: string;
}

export function describeError(error: unknown): ErrorDisplay {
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

export function formatErrorWithTrace(error: unknown): string {
  const info = describeError(error);
  const prefix = info.code ? `[${info.code}] ` : '';
  const trace = info.traceId ? `（traceId: ${info.traceId}）` : '';
  return `${prefix}${info.message}${trace}`;
}
