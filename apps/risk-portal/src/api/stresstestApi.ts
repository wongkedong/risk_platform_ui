import { httpClient } from '@risk-platform/shared-ui';

export interface StressPageResult<T> {
  items: T[];
  records?: T[];
  total: number;
  pageNo: number;
  pageSize: number;
  hasMore?: boolean;
  [key: string]: unknown;
}

function normalizeList<T>(
  result: T[] | { items?: T[]; records?: T[] } | null | undefined,
): T[] {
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
  result: StressPageResult<T> | T[] | null | undefined,
  page: number,
  pageSize: number,
): StressPageResult<T> {
  if (!result) {
    return { items: [], records: [], total: 0, pageNo: page, pageSize, hasMore: false };
  }
  if (Array.isArray(result)) {
    return {
      items: result,
      records: result,
      total: result.length,
      pageNo: page,
      pageSize,
      hasMore: false,
    };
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

export function formatDecimal(value: unknown, precision = 6): string {
  if (value === null || value === undefined || value === '') {
    return '-';
  }
  const numeric = Number(String(value).replace(/,/g, ''));
  if (!Number.isFinite(numeric)) {
    return String(value);
  }
  return numeric.toFixed(precision);
}

// ------------------------------------------------------------------ types

export interface StressScenarioView {
  id?: number;
  scenarioCode: string;
  scenarioName: string;
  scenarioType: string;
  shockParams?: Record<string, unknown>;
  status?: string;
  createdBy?: string;
  createdAt?: string;
  updatedBy?: string;
  updatedAt?: string;
  deleted?: boolean;
  [key: string]: unknown;
}

export interface StressScenarioPayload {
  scenarioCode: string;
  scenarioName: string;
  scenarioType: string;
  shockParams: Record<string, unknown>;
  status?: string;
}

export interface StressTemplateView {
  id?: number;
  templateCode: string;
  templateName: string;
  scenarioIds?: Array<number | string>;
  outputIndicators?: string[];
  portIds?: string[];
  isDefault?: boolean;
  createdBy?: string;
  createdAt?: string;
  deleted?: boolean;
  [key: string]: unknown;
}

export interface StressTemplatePayload {
  templateCode: string;
  templateName: string;
  scenarioIds: number[];
  outputIndicators: string[];
  portIds: string[];
  isDefault: boolean;
}

export interface LiquidityCoeffView {
  id?: number;
  assetClass: string;
  termBucket: string;
  conversionCoeff: string | number;
  redemptionShockRate: string | number;
  effectiveDate: string;
  createdBy?: string;
  createdAt?: string;
  [key: string]: unknown;
}

export interface LiquidityCoeffPayload {
  assetClass: string;
  termBucket: string;
  conversionCoeff: string | number;
  redemptionShockRate: string | number;
  effectiveDate: string;
}

export interface StressTaskReceipt {
  taskId: string;
  instanceId?: string;
  taskType?: string;
  state?: string;
  progress?: number;
  [key: string]: unknown;
}

export interface StressTaskSubmitPayload {
  templateId?: number;
  scenarioId?: number;
  portIds: string[];
  bizDate?: string;
  engineType?: string;
}

export interface StressTaskView {
  id?: number;
  taskId: string;
  testId?: string;
  templateSnapshot?: Record<string, unknown>;
  scenarioSnapshot?: Record<string, unknown>;
  bizDate?: string;
  portIds?: string[];
  engineType?: string;
  status?: string;
  state?: string;
  progress?: number;
  phase?: string;
  message?: string;
  errorMessage?: string | null;
  durationMs?: number | null;
  createdBy?: string;
  createdAt?: string;
  [key: string]: unknown;
}

export interface StressPortfolioView {
  portId: string;
  portfolioName?: string;
  managerName?: string;
  portType?: string;
  riskLevel?: string;
  netAsset?: string | number;
  nvFallAmtLight?: string | number;
  netValueFallLight?: string | number;
  pressNvLight?: string | number;
  avgRemainDuraionCth?: string | number;
  pInvesterPercent?: string | number;
  iInvesterPercent?: string | number;
  [key: string]: unknown;
}

export interface StressPortfolioResponse {
  testId: string;
  items: StressPortfolioView[];
  summary?: Record<string, unknown>;
  total?: number;
  [key: string]: unknown;
}

export interface StressAssetView {
  portId: string;
  secId: string;
  code?: string;
  mdate?: string;
  stObjType?: string;
  ouponSpecies?: string;
  fullMv?: string | number;
  mDuration?: string | number;
  dayBeta?: string | number;
  nvFallAmtLight?: string | number;
  netValueFallLight?: string | number;
  pressNvLight?: string | number;
  [key: string]: unknown;
}

export interface StressExplainItem {
  portId?: string;
  code?: string;
  indId?: string;
  level?: string;
  indValue?: string | number;
  calcProc?: string;
  [key: string]: unknown;
}

export interface StressExplainResult {
  testId: string;
  portId?: string;
  indId?: string;
  calcProc?: string | null;
  items: StressExplainItem[];
  total?: number;
  [key: string]: unknown;
}

export interface StressLiquidityRiskView {
  portId?: string;
  validDate?: string;
  penetrateClass?: string;
  cashMv?: string | number;
  cashRatio?: string | number;
  netRedPercent?: string | number;
  limitLiquidityMv?: string | number;
  limitLiquidityRatio?: string | number;
  [key: string]: unknown;
}

export interface RiskFactorCalcInput {
  portId: string;
  bizDate?: string;
  factorType: string;
  baseNav?: string | number;
  modifiedDuration?: string | number;
  shockBp?: string | number;
  shockPct?: string | number;
}

export interface RiskFactorCalcResult {
  portId?: string;
  baseNav?: string | number;
  shockedNav?: string | number;
  pnl?: string | number;
  drawdownPct?: string | number;
  calcProc?: string;
  [key: string]: unknown;
}

// ------------------------------------------------------------------ config: scenarios

export async function listStressScenarios(): Promise<StressScenarioView[]> {
  const result = await httpClient.get<StressScenarioView[] | StressPageResult<StressScenarioView>>(
    '/api/v1/stresstest/config/scenarios',
  );
  return normalizeList(result);
}

export function createStressScenario(payload: StressScenarioPayload): Promise<StressScenarioView> {
  return httpClient.post<StressScenarioView>('/api/v1/stresstest/config/scenarios', payload);
}

export function updateStressScenario(
  scenarioId: number,
  payload: Partial<StressScenarioPayload>,
): Promise<StressScenarioView> {
  return httpClient.put<StressScenarioView>(
    `/api/v1/stresstest/config/scenarios/${scenarioId}`,
    payload,
  );
}

export function deleteStressScenario(scenarioId: number): Promise<Record<string, unknown>> {
  return httpClient.delete<Record<string, unknown>>(
    `/api/v1/stresstest/config/scenarios/${scenarioId}`,
  );
}

// ------------------------------------------------------------------ config: templates

export async function listStressTemplates(): Promise<StressTemplateView[]> {
  const result = await httpClient.get<StressTemplateView[] | StressPageResult<StressTemplateView>>(
    '/api/v1/stresstest/config/templates',
  );
  return normalizeList(result);
}

export function createStressTemplate(payload: StressTemplatePayload): Promise<StressTemplateView> {
  return httpClient.post<StressTemplateView>('/api/v1/stresstest/config/templates', payload);
}

export function updateStressTemplate(
  templateId: number,
  payload: Partial<StressTemplatePayload>,
): Promise<StressTemplateView> {
  return httpClient.put<StressTemplateView>(
    `/api/v1/stresstest/config/templates/${templateId}`,
    payload,
  );
}

export function deleteStressTemplate(templateId: number): Promise<Record<string, unknown>> {
  return httpClient.delete<Record<string, unknown>>(
    `/api/v1/stresstest/config/templates/${templateId}`,
  );
}

// ------------------------------------------------------------------ config: liquidity coefficients

export async function listLiquidityCoeffs(): Promise<LiquidityCoeffView[]> {
  const result = await httpClient.get<LiquidityCoeffView[] | StressPageResult<LiquidityCoeffView>>(
    '/api/v1/stresstest/config/liquidity-coeffs',
  );
  return normalizeList(result);
}

export function createLiquidityCoeff(payload: LiquidityCoeffPayload): Promise<LiquidityCoeffView> {
  return httpClient.post<LiquidityCoeffView>(
    '/api/v1/stresstest/config/liquidity-coeffs',
    payload,
  );
}

export function updateLiquidityCoeff(
  id: number,
  payload: Partial<LiquidityCoeffPayload>,
): Promise<LiquidityCoeffView> {
  return httpClient.put<LiquidityCoeffView>(
    `/api/v1/stresstest/config/liquidity-coeffs/${id}`,
    payload,
  );
}

export function deleteLiquidityCoeff(id: number): Promise<Record<string, unknown>> {
  return httpClient.delete<Record<string, unknown>>(
    `/api/v1/stresstest/config/liquidity-coeffs/${id}`,
  );
}

// ------------------------------------------------------------------ tasks

export function submitStressTask(payload: StressTaskSubmitPayload): Promise<StressTaskReceipt> {
  return httpClient.post<StressTaskReceipt>('/api/v1/stresstest/tasks', payload);
}

export async function listStressTasks(
  params: { status?: string; engineType?: string; page?: number; pageSize?: number } = {},
): Promise<StressPageResult<StressTaskView>> {
  const page = Number(params.page ?? 1);
  const pageSize = Number(params.pageSize ?? 20);
  const result = await httpClient.get<StressPageResult<StressTaskView> | StressTaskView[]>(
    '/api/v1/stresstest/tasks',
    { params },
  );
  return normalizePage(result, page, pageSize);
}

export function getStressTask(taskId: string): Promise<StressTaskView> {
  return httpClient.get<StressTaskView>(
    `/api/v1/stresstest/tasks/${encodeURIComponent(taskId)}`,
  );
}

export function cancelStressTask(taskId: string): Promise<StressTaskReceipt> {
  return httpClient.post<StressTaskReceipt>(
    `/api/v1/stresstest/tasks/${encodeURIComponent(taskId)}/cancel`,
  );
}

export async function simulateRiskFactor(
  payload: RiskFactorCalcInput,
): Promise<RiskFactorCalcResult> {
  return httpClient.post<RiskFactorCalcResult>(
    '/api/v1/stresstest/factor-calc/simulate',
    payload,
  );
}

// ------------------------------------------------------------------ results

export async function fetchStressPortfolios(testId: string): Promise<StressPortfolioResponse> {
  const result = await httpClient.get<StressPortfolioResponse>(
    `/api/v1/stresstest/results/${encodeURIComponent(testId)}/portfolios`,
  );
  const items = normalizeList<StressPortfolioView>(result);
  return {
    ...result,
    testId: result?.testId ?? testId,
    items,
    total: Number(result?.total ?? items.length),
  };
}

export async function fetchStressAssets(
  testId: string,
  params: { portId?: string; secId?: string; page?: number; pageSize?: number } = {},
): Promise<StressPageResult<StressAssetView>> {
  const page = Number(params.page ?? 1);
  const pageSize = Number(params.pageSize ?? 20);
  const result = await httpClient.get<StressPageResult<StressAssetView> | StressAssetView[]>(
    `/api/v1/stresstest/results/${encodeURIComponent(testId)}/assets`,
    { params },
  );
  return normalizePage(result, page, pageSize);
}

export async function fetchStressExplain(
  testId: string,
  params: { portId?: string; indId?: string },
): Promise<StressExplainResult> {
  const result = await httpClient.get<StressExplainResult>(
    `/api/v1/stresstest/results/${encodeURIComponent(testId)}/explain`,
    { params },
  );
  const items = normalizeList<StressExplainItem>(result);
  return {
    ...result,
    testId: result?.testId ?? testId,
    items,
    total: Number(result?.total ?? items.length),
  };
}

export async function fetchLiquidityRisk(
  params: {
    portId?: string;
    bizDate?: string;
    penetrateClass?: string;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<StressPageResult<StressLiquidityRiskView>> {
  const page = Number(params.page ?? 1);
  const pageSize = Number(params.pageSize ?? 20);
  const result = await httpClient.get<
    StressPageResult<StressLiquidityRiskView> | StressLiquidityRiskView[]
  >('/api/v1/stresstest/results/liquidity', { params });
  return normalizePage(result, page, pageSize);
}

export function submitStressExport(
  testId: string,
  body: Record<string, unknown> = {},
): Promise<StressTaskReceipt> {
  return httpClient.post<StressTaskReceipt>(
    `/api/v1/stresstest/results/${encodeURIComponent(testId)}/exports`,
    body,
  );
}
