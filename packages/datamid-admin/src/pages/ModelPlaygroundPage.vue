<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ElAlert, ElButton, ElInput, ElOption, ElSelect } from 'element-plus';
import {
  FinanceTable,
  StatusTag,
  type FinanceTableColumn,
} from '@risk-platform/shared-ui';
import {
  getModel,
  listModels,
  pageRecords,
  queryModel,
  type ModelDetail,
  type ModelParamMeta,
  type ModelSummary,
  type TabularResult,
} from '../api/datamidApi';

const models = ref<ModelSummary[]>([]);
const modelsLoading = ref(false);
const modelError = ref<string | null>(null);
const keyword = ref('');
const kindFilter = ref<'ALL' | 'SINGLE' | 'COMPOSITE'>('ALL');
const selectedCode = ref<string | null>(null);
const detail = ref<ModelDetail | null>(null);
const detailLoading = ref(false);
const paramValues = ref<Record<string, string>>({});
const maxRowsInput = ref('200');
const querying = ref(false);
const queryError = ref<string | null>(null);
const result = ref<TabularResult | null>(null);
const clientElapsedMs = ref<number | null>(null);

const filteredModels = computed(() => {
  const term = keyword.value.trim().toLowerCase();
  return models.value.filter((model) => {
    const kind = (model.modelKind ?? '').toUpperCase();
    if (kindFilter.value !== 'ALL' && kind !== kindFilter.value) {
      return false;
    }
    if (!term) {
      return true;
    }
    const code = (model.modelCode ?? '').toLowerCase();
    const name = (model.modelName ?? '').toLowerCase();
    return code.includes(term) || name.includes(term);
  });
});

const params = computed<ModelParamMeta[]>(() => detail.value?.params ?? []);
const joins = computed(() => detail.value?.joins ?? []);

const resultColumns = computed<FinanceTableColumn<Record<string, unknown>>[]>(() =>
  (result.value?.columns ?? []).map((column) => ({
    key: column.name,
    title: column.label || column.name,
    minWidth: 140,
    sortable: true,
  })),
);

const resultRows = computed<Record<string, unknown>[]>(() =>
  (result.value?.rows ?? []).map((row, index) => ({ __rowId: index, ...row })),
);

const cacheHit = computed(() => {
  const raw = result.value?.metrics?.cacheHit;
  return raw === true || raw === 'true' || raw === 1;
});

const metricsElapsedMs = computed<number | null>(() => {
  const raw = result.value?.metrics?.elapsedMs;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
});

const displayElapsedMs = computed<number | null>(() =>
  metricsElapsedMs.value !== null ? metricsElapsedMs.value : clientElapsedMs.value,
);

function modelKindLabel(kind: string | null | undefined): string {
  const normalized = (kind ?? '').toUpperCase();
  if (normalized === 'SINGLE') {
    return '单模型';
  }
  if (normalized === 'COMPOSITE') {
    return '复合模型';
  }
  return kind ?? '-';
}

function resolveModelKindLabel(model: ModelSummary): string {
  return modelKindLabel(model.modelKind);
}

function resolveDetailKindLabel(): string {
  return modelKindLabel(detail.value?.modelKind);
}

async function loadModels(): Promise<void> {
  modelsLoading.value = true;
  modelError.value = null;
  try {
    const response = await listModels({ page: 1, pageSize: 200 });
    models.value = pageRecords(response);
    if (!selectedCode.value && models.value.length > 0) {
      await selectModel(models.value[0].modelCode);
    }
  } catch (error) {
    modelError.value = error instanceof Error ? error.message : String(error);
  } finally {
    modelsLoading.value = false;
  }
}

async function selectModel(modelCode: string): Promise<void> {
  selectedCode.value = modelCode;
  detailLoading.value = true;
  modelError.value = null;
  result.value = null;
  queryError.value = null;
  clientElapsedMs.value = null;
  try {
    const meta = await getModel(modelCode);
    detail.value = meta;
    const nextValues: Record<string, string> = {};
    for (const param of meta.params ?? []) {
      nextValues[param.param] =
        param.defaultValue === null || param.defaultValue === undefined
          ? ''
          : String(param.defaultValue);
    }
    paramValues.value = nextValues;
  } catch (error) {
    detail.value = null;
    modelError.value = error instanceof Error ? error.message : String(error);
  } finally {
    detailLoading.value = false;
  }
}

async function runQuery(): Promise<void> {
  if (!detail.value) {
    return;
  }
  querying.value = true;
  queryError.value = null;
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const queryParams: Record<string, unknown> = {};
    for (const param of detail.value.params ?? []) {
      const raw = paramValues.value[param.param];
      if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
        queryParams[param.param] = raw;
      }
    }
    const parsedMaxRows = Number.parseInt(maxRowsInput.value, 10);
    const body = {
      params: queryParams,
      ...(Number.isFinite(parsedMaxRows) && parsedMaxRows > 0 ? { maxRows: parsedMaxRows } : {}),
    };
    const response = await queryModel(detail.value.modelCode, body);
    const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    clientElapsedMs.value = Math.max(0, Math.round(endedAt - startedAt));
    result.value = {
      columns: response.columns ?? [],
      rows: response.rows ?? [],
      totalRows: response.totalRows ?? response.rows?.length ?? 0,
      truncated: Boolean(response.truncated),
      metrics: response.metrics ?? {},
    };
  } catch (error) {
    queryError.value = error instanceof Error ? error.message : String(error);
  } finally {
    querying.value = false;
  }
}

onMounted(() => {
  void loadModels();
});
</script>

<template>
  <section class="model-page" data-testid="model-playground-page">
    <aside class="model-list">
      <div class="model-list__filters">
        <ElInput
          v-model="keyword"
          size="small"
          placeholder="搜索模型编码/名称"
          clearable
          data-testid="model-keyword"
        />
        <ElSelect v-model="kindFilter" size="small" class="model-list__kind" data-testid="model-kind-filter">
          <ElOption label="全部模型" value="ALL" />
          <ElOption label="单模型" value="SINGLE" />
          <ElOption label="复合模型" value="COMPOSITE" />
        </ElSelect>
      </div>

      <ElAlert
        v-if="modelError"
        type="error"
        :closable="false"
        :title="modelError"
        data-testid="model-list-error"
      />

      <div v-if="modelsLoading" class="model-list__loading">模型加载中...</div>
      <ul v-else class="model-list__items" data-testid="model-list">
        <li
          v-for="model in filteredModels"
          :key="model.modelCode"
          class="model-list__item"
          :class="{ 'model-list__item--active': model.modelCode === selectedCode }"
          :data-model-code="model.modelCode"
          @click="selectModel(model.modelCode)"
        >
          <div class="model-list__code">{{ model.modelCode }}</div>
          <div class="model-list__name">{{ model.modelName || model.modelDesc || '-' }}</div>
          <StatusTag
            value="INFO"
            :label="resolveModelKindLabel(model)"
            :type="model.modelKind === 'COMPOSITE' ? 'warning' : 'primary'"
          />
        </li>
        <li v-if="filteredModels.length === 0" class="model-list__empty">暂无模型</li>
      </ul>
    </aside>

    <div class="model-detail">
      <div v-if="!detail && !detailLoading" class="model-detail__placeholder">
        请选择左侧模型查看 SQL 模板与参数定义
      </div>
      <div v-else-if="detailLoading" class="model-detail__placeholder">模型元数据加载中...</div>
      <template v-else-if="detail">
        <header class="model-detail__header">
          <div>
            <h2 class="model-detail__title">{{ detail.modelCode }}</h2>
            <p class="model-detail__desc">{{ detail.modelName || '-' }} · {{ detail.modelDesc || '无描述' }}</p>
          </div>
          <StatusTag
            value="INFO"
            :label="resolveDetailKindLabel()"
            :type="detail.modelKind === 'COMPOSITE' ? 'warning' : 'primary'"
          />
        </header>

        <section class="model-detail__section">
          <h3 class="model-detail__section-title">SQL 模板</h3>
          <pre class="model-sql" data-testid="model-sql">{{ detail.readInfo?.sql || '复合模型无单一 SQL 模板' }}</pre>
          <p v-if="detail.readInfo" class="model-detail__meta">
            数据源：{{ detail.readInfo.dataSourceId }} · 方言：{{ detail.readInfo.dbType }}
          </p>
        </section>

        <section v-if="joins.length > 0" class="model-detail__section">
          <h3 class="model-detail__section-title">复合关联</h3>
          <ul class="model-joins">
            <li v-for="(join, index) in joins" :key="index">
              {{ join.indexInfo }} ↔ {{ join.indexInfo2 }}（{{ join.joinType || 'JOIN' }}）
            </li>
          </ul>
        </section>

        <section class="model-detail__section">
          <h3 class="model-detail__section-title">参数定义与试跑</h3>
          <div v-if="params.length === 0" class="model-detail__meta">该模型无入参定义</div>
          <div class="model-params">
            <div v-for="param in params" :key="param.param" class="model-param">
              <label class="model-param__label" :for="`param-${param.param}`">
                {{ param.param }}
                <span v-if="param.mustNotEmpty" class="model-param__required">*</span>
              </label>
              <ElInput
                :id="`param-${param.param}`"
                v-model="paramValues[param.param]"
                size="small"
                :placeholder="param.desc || param.defaultValue || `请输入 ${param.param}`"
                :data-testid="`param-input-${param.param}`"
              />
              <span v-if="param.desc" class="model-param__desc">{{ param.desc }}</span>
            </div>
            <div class="model-param">
              <label class="model-param__label" for="model-max-rows">maxRows</label>
              <ElInput
                id="model-max-rows"
                v-model="maxRowsInput"
                size="small"
                placeholder="最大返回行数"
                data-testid="max-rows-input"
              />
            </div>
          </div>
          <div class="model-detail__actions">
            <ElButton
              type="primary"
              size="small"
              :loading="querying"
              data-testid="run-model-query"
              @click="runQuery"
            >
              在线试跑
            </ElButton>
          </div>
        </section>

        <ElAlert
          v-if="queryError"
          type="error"
          :closable="false"
          :title="`试跑失败：${queryError}`"
          data-testid="model-query-error"
        />

        <section v-if="result" class="model-detail__section" data-testid="model-query-result">
          <h3 class="model-detail__section-title">试跑结果</h3>
          <div class="model-result__metrics">
            <span class="model-result__metric" data-testid="query-elapsed">
              耗时 {{ displayElapsedMs ?? 0 }} ms
            </span>
            <StatusTag
              value="INFO"
              :label="cacheHit ? '缓存命中' : '缓存未命中'"
              :type="cacheHit ? 'success' : 'info'"
              data-testid="cache-hit-tag"
            />
            <span class="model-result__metric" data-testid="query-total-rows">
              总行数 {{ result.totalRows }} · 返回 {{ result.rows.length }} 行
            </span>
          </div>
          <ElAlert
            v-if="result.truncated"
            type="warning"
            :closable="false"
            title="结果已截断"
            :description="`返回行数已达 maxRows 上限（totalRows=${result.totalRows}）`"
            data-testid="truncated-alert"
          />
          <FinanceTable
            table-id="model-result-table"
            row-key="__rowId"
            :columns="resultColumns"
            :data="resultRows"
            :loading="querying"
            :height="360"
          />
        </section>
      </template>
    </div>
  </section>
</template>

<style scoped>
.model-page {
  display: flex;
  gap: 12px;
  min-height: 560px;
  padding: 16px;
  color: var(--fin-text);
  background: var(--fin-bg);
}

.model-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 280px;
  flex: 0 0 280px;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.model-list__filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.model-list__filters .el-input {
  flex: 1 1 120px;
  min-width: 120px;
}

.model-list__kind {
  width: 120px;
  flex: 0 0 120px;
}

.model-list__items {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow: auto;
}

.model-list__item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  cursor: pointer;
}

.model-list__item:hover {
  background: var(--fin-table-row-hover);
}

.model-list__item--active {
  border-color: var(--fin-primary);
  background: var(--fin-primary-soft);
}

.model-list__code {
  font-weight: 600;
  font-size: 13px;
}

.model-list__name,
.model-list__loading,
.model-list__empty {
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.model-detail {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.model-detail__placeholder {
  padding: 40px;
  text-align: center;
  color: var(--fin-text-secondary);
}

.model-detail__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.model-detail__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.model-detail__desc,
.model-detail__meta,
.model-param__desc {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.model-detail__section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.model-detail__section-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}

.model-sql {
  max-height: 180px;
  margin: 0;
  padding: 10px;
  overflow: auto;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface-muted);
  font-family: var(--fin-font-mono);
  font-size: 12px;
  white-space: pre-wrap;
}

.model-joins {
  margin: 0;
  padding-left: 18px;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.model-params {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 10px;
}

.model-param {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.model-param__label {
  font-size: 12px;
  font-weight: 500;
}

.model-param__required {
  color: var(--fin-danger);
}

.model-detail__actions {
  display: flex;
  gap: 8px;
}

.model-result__metrics {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.model-result__metric {
  color: var(--fin-text-secondary);
}
</style>
