import { httpClient } from '@risk-platform/shared-ui';

export interface PageResult<T> {
  records: T[];
  items?: T[];
  list?: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface PageQuery {
  page?: number;
  pageSize?: number;
}

export function pageRecords<T>(result: PageResult<T> | null | undefined): T[] {
  if (!result) {
    return [];
  }
  if (Array.isArray(result.records)) {
    return result.records;
  }
  if (Array.isArray(result.items)) {
    return result.items;
  }
  if (Array.isArray(result.list)) {
    return result.list;
  }
  return [];
}

// ------------------------------------------------------------------ datasources

export interface DatasourceView {
  id: string;
  dataSourceId: string;
  name: string;
  type: string | null;
  jdbcUrl: string;
  username: string | null;
  maxConnections: number;
  minConnections: number;
  readOnly: boolean;
  hasPassword: boolean;
}

export interface DatasourceTestResult {
  dataSourceId: string;
  reachable: boolean;
  success: boolean;
  latencyMs: number;
  testedAt: string;
  message?: string;
}

export function listDatasources(): Promise<DatasourceView[]> {
  return httpClient.get<DatasourceView[]>('/api/v1/admin/datasources');
}

export function testDatasource(id: string): Promise<DatasourceTestResult> {
  return httpClient.post<DatasourceTestResult>(
    `/api/v1/admin/datasources/${encodeURIComponent(id)}/test`,
  );
}

// ------------------------------------------------------------------ models

export interface ModelSummary {
  modelCode: string;
  modelName: string | null;
  modelDesc: string | null;
  modelKind: string;
  modelType: string | null;
  readDbType: string | null;
  writeDbType: string | null;
  indLevel: string | null;
}

export interface ModelFieldMeta {
  key: string;
  alias?: string | null;
  label?: string | null;
  type?: string | null;
  desc?: string | null;
  hide?: boolean;
  backFunc?: string | null;
  singleModelCode?: string | null;
}

export interface ModelParamMeta {
  param: string;
  desc?: string | null;
  paramType?: string | null;
  criteriaLeft?: string | null;
  calcMethod?: string | null;
  defaultValue?: string | null;
  mustNotEmpty?: boolean;
  fieldName?: string | null;
}

export interface ModelReadInfo {
  readInfoId: string;
  dataSourceId: string;
  dbType: string;
  sql: string;
}

export interface ModelJoinEdge {
  indexInfo: string;
  indexInfo2: string;
  appJoinKey?: string[];
  appJoinKey2?: string[];
  joinType?: string | null;
}

export interface ModelDetail {
  modelKind: string;
  modelCode: string;
  classInfoId?: string | null;
  modelName?: string | null;
  modelDesc?: string | null;
  modelType?: string | null;
  readDbType?: string | null;
  writeDbType?: string | null;
  appendCriteria?: boolean;
  indLevel?: string | null;
  readInfo?: ModelReadInfo | null;
  fields?: ModelFieldMeta[];
  params?: ModelParamMeta[];
  joins?: ModelJoinEdge[];
}

export interface ModelQueryRequest {
  params?: Record<string, unknown>;
  sqlParams?: Record<string, unknown>;
  bizDate?: string;
  batchNo?: string;
  tenantId?: string;
  selectedFields?: string[];
  maxRows?: number;
  queryTimeoutMs?: number;
  offset?: number;
  pageSize?: number;
  forced?: boolean;
}

export interface TabularColumnMeta {
  name: string;
  label?: string;
  typeName?: string;
  nullable?: boolean;
  precision?: number | null;
  scale?: number | null;
  length?: number | null;
  comment?: string | null;
}

export interface TabularResult {
  columns: TabularColumnMeta[];
  rows: Record<string, unknown>[];
  totalRows: number;
  truncated: boolean;
  metrics?: Record<string, unknown>;
}

export function listModels(
  params: PageQuery & { keyword?: string; type?: string } = {},
): Promise<PageResult<ModelSummary>> {
  return httpClient.get<PageResult<ModelSummary>>('/api/v1/admin/models', {
    params: { ...params },
  });
}

export function getModel(modelCode: string): Promise<ModelDetail> {
  return httpClient.get<ModelDetail>(`/api/v1/admin/models/${encodeURIComponent(modelCode)}`);
}

export function queryModel(
  modelCode: string,
  body: ModelQueryRequest,
): Promise<TabularResult> {
  return httpClient.post<TabularResult>(
    `/api/v1/platform/models/${encodeURIComponent(modelCode)}/query`,
    body,
  );
}

// ------------------------------------------------------------------ plugins & ETL

export const SAMPLE_A_PLUGIN_ID = 'dwd-ast-info-processor';
export const SAMPLE_A_TARGET_TABLE = 'DWD_AST_INFO';

export interface PluginDescriptorView {
  pluginId: string;
  pluginName: string;
  pluginVersion: string;
  spiVersion: string;
  pluginKind: string;
  sourceType: string;
  artifactLocation: string;
  provider: string;
  entryPoint: string;
  priority: number;
  requires: string[];
  capabilities: Record<string, unknown>;
  enabled: boolean;
}

export interface PluginConflict {
  pluginId: string;
  message: string;
  firstLocation: string | null;
  secondLocation: string | null;
  firstVersion: string | null;
  secondVersion: string | null;
  conflictLocations: string[];
}

export interface PluginListResponse {
  plugins: PluginDescriptorView[];
  total: number;
  conflicts: PluginConflict[];
  pluginDir: string;
  loadError?: string;
}

export interface EtlTriggerResponse {
  pluginId: string;
  taskId?: string;
  executed: boolean;
  result?: unknown;
}

export interface EtlLogView {
  logId: string | null;
  source: string;
  taskId: string | null;
  name: string | null;
  taskType: string | null;
  status: string | null;
  progressPercent: number | null;
  startedAt: string | null;
  endedAt: string | null;
  successCount: number | null;
  failedCount: number | null;
  errorCode: string | null;
  message: string | null;
  instanceId: string | null;
}

export function listPlugins(): Promise<PluginListResponse> {
  return httpClient.get<PluginListResponse>('/api/v1/admin/plugins');
}

export function triggerEtl(
  pluginId: string,
  body: Record<string, unknown> = {},
): Promise<EtlTriggerResponse> {
  return httpClient.post<EtlTriggerResponse>(
    `/api/v1/admin/etl/${encodeURIComponent(pluginId)}/trigger`,
    body,
  );
}

export function listEtlLogs(params: PageQuery = {}): Promise<PageResult<EtlLogView>> {
  return httpClient.get<PageResult<EtlLogView>>('/api/v1/admin/etl/logs', {
    params: { ...params },
  });
}

// ------------------------------------------------------------------ cache audit

export interface CacheInvalidationLog {
  id: number | null;
  eventId: string | null;
  eventType: string | null;
  namespace: string | null;
  invalidationLevel: string | null;
  affectedTables: string | null;
  affectedDates: string | null;
  modelRefs: string | null;
  tags: string | null;
  evictedCount: number;
  forcedEpoch: number | null;
  reason: string | null;
  createdAt: string | null;
}

export interface CacheEvictResult {
  namespace: string;
  evicted: number;
  level: string;
  reason: string;
  occurredAt: string;
}

export function listCacheInvalidationLogs(
  params: PageQuery & { namespace?: string; level?: string; eventType?: string } = {},
): Promise<PageResult<CacheInvalidationLog>> {
  return httpClient.get<PageResult<CacheInvalidationLog>>(
    '/api/v1/admin/cache/invalidation-logs',
    { params: { ...params } },
  );
}

export function evictCache(namespace: string): Promise<CacheEvictResult> {
  return httpClient.post<CacheEvictResult>('/api/v1/admin/cache/evict', { namespace });
}

// ------------------------------------------------------------------ ACL tasks

export interface AclTaskSummary {
  taskId: string;
  queueName: string;
  taskType: string | null;
  state: string;
  progressPercent: number;
  createdAt: string | null;
  updatedAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface AsyncReceipt {
  taskId: string;
  instanceId: string | null;
  parentInstanceId: string | null;
  taskType: string | null;
  state: string;
  progressPercent: number;
  retryCount: number;
  maxRetry: number;
  submittedAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  cancelable: boolean;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface AclTaskEventRecord {
  seq: number;
  type?: string;
  taskId?: string;
  state?: string;
  phase?: string;
  progressPercent?: number;
  message?: string;
  errorCode?: string | null;
  timestamp?: string;
}

/**
 * The Phase 2 admin log endpoint aggregates `adpt_interfacelog` and `jx_acl_task`; the monitor
 * page consumes the `JX_ACL_TASK` slice as the unified 8-state task list.
 */
export async function listAclTasks(params: PageQuery = {}): Promise<PageResult<AclTaskSummary>> {
  const response = await listEtlLogs(params);
  const records = pageRecords(response)
    .filter((log) => log.source === 'JX_ACL_TASK')
    .map<AclTaskSummary>((log) => ({
      taskId: log.taskId ?? log.logId ?? '',
      queueName: log.name ?? '-',
      taskType: log.taskType,
      state: log.status ?? 'UNKNOWN',
      progressPercent: log.progressPercent ?? 0,
      createdAt: log.startedAt,
      updatedAt: log.endedAt,
      errorCode: log.errorCode,
      errorMessage: log.message,
    }));
  return {
    ...response,
    records,
    items: records,
    list: records,
    total: records.length,
  };
}

export function getAclTaskReceipt(taskId: string): Promise<AsyncReceipt> {
  return httpClient.get<AsyncReceipt>(
    `/api/v1/acl/tasks/${encodeURIComponent(taskId)}/receipt`,
  );
}

export function getAclTaskEvents(
  taskId: string,
  afterSeq?: number,
): Promise<AclTaskEventRecord[]> {
  return httpClient.get<AclTaskEventRecord[]>(
    `/api/v1/acl/tasks/${encodeURIComponent(taskId)}/events`,
    { params: { afterSeq } },
  );
}

export function cancelAclTask(taskId: string, reason?: string): Promise<AsyncReceipt> {
  return httpClient.post<AsyncReceipt>(
    `/api/v1/acl/tasks/${encodeURIComponent(taskId)}/cancel`,
    { reason },
  );
}

// ------------------------------------------------------------------ semantic views

export interface SemanticFieldMeta {
  fieldCode: string;
  physicalColumn: string;
  displayName?: string | null;
  fieldType: string;
  aggregateExpr?: string | null;
  dictCode?: string | null;
  filterable?: boolean | null;
  scale?: number | null;
  columnWidth?: number | null;
  sortNo?: number | null;
}

export interface SemanticViewDefinition {
  id?: number | null;
  viewCode: string;
  viewName?: string | null;
  description?: string | null;
  datasource: string;
  tableName: string;
  defaultSort?: string | null;
  requiredPermission?: string | null;
  exportEnabled?: boolean | null;
  status?: string | null;
  versionNo?: number | null;
  baseFilter?: string | null;
  fields?: SemanticFieldMeta[];
}

export interface SemanticColumnMeta {
  name: string;
  field?: string | null;
  label?: string | null;
  type?: string | null;
  dictCode?: string | null;
  scale?: number | null;
  width?: number | null;
  filterable?: boolean | null;
}

export interface SemanticFilterCondition {
  field: string;
  operator?: string;
  value: unknown;
}

export interface SemanticSortCondition {
  field: string;
  direction?: 'ASC' | 'DESC' | string;
}

export interface SemanticQueryRequest {
  filters?: SemanticFilterCondition[];
  sorts?: SemanticSortCondition[];
  pageNo?: number;
  pageSize?: number;
  fileType?: string;
  exportName?: string;
}

export interface SemanticQueryResult {
  items: Record<string, unknown>[];
  total: number;
  pageNo: number;
  pageSize: number;
  hasMore: boolean;
  columns: SemanticColumnMeta[];
}

export function listSemanticViews(): Promise<SemanticViewDefinition[]> {
  return httpClient.get<SemanticViewDefinition[]>('/api/v1/datamid/semantic/views');
}

export function getSemanticView(viewCode: string): Promise<SemanticViewDefinition> {
  return httpClient.get<SemanticViewDefinition>(
    `/api/v1/datamid/semantic/views/${encodeURIComponent(viewCode)}`,
  );
}

export function querySemanticView(
  viewCode: string,
  body: SemanticQueryRequest,
): Promise<SemanticQueryResult> {
  return httpClient.post<SemanticQueryResult>(
    `/api/v1/datamid/semantic/views/${encodeURIComponent(viewCode)}/query`,
    body,
  );
}

export function exportSemanticView(
  viewCode: string,
  body: SemanticQueryRequest,
): Promise<AsyncReceipt> {
  return httpClient.post<AsyncReceipt>(
    `/api/v1/datamid/semantic/views/${encodeURIComponent(viewCode)}/export`,
    body,
  );
}
