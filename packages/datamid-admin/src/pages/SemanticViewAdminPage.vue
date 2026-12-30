<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ElAlert, ElButton, ElInput, ElOption, ElSelect } from 'element-plus';
import {
  FinanceTable,
  StatusTag,
  type FinanceTableColumn,
} from '@risk-platform/shared-ui';
import {
  exportSemanticView,
  listSemanticViews,
  querySemanticView,
  type AsyncReceipt,
  type SemanticColumnMeta,
  type SemanticFieldMeta,
  type SemanticFilterCondition,
  type SemanticQueryResult,
  type SemanticSortCondition,
  type SemanticViewDefinition,
} from '../api/datamidApi';

const views = ref<SemanticViewDefinition[]>([]);
const viewsLoading = ref(false);
const listError = ref<string | null>(null);
const selectedCode = ref<string | null>(null);

const filterField = ref('');
const filterOperator = ref('=');
const filterValue = ref('');
const sortField = ref('');
const sortDirection = ref<'ASC' | 'DESC'>('DESC');
const pageNo = ref('1');
const pageSize = ref('20');
const fileType = ref<'CSV' | 'XLSX'>('CSV');

const querying = ref(false);
const queryError = ref<string | null>(null);
const result = ref<SemanticQueryResult | null>(null);

const exporting = ref(false);
const exportError = ref<string | null>(null);
const exportReceipt = ref<AsyncReceipt | null>(null);

const selectedView = computed(
  () => views.value.find((view) => view.viewCode === selectedCode.value) ?? null,
);
const filterableFields = computed<SemanticFieldMeta[]>(() =>
  (selectedView.value?.fields ?? []).filter((field) => field.filterable !== false),
);

function fieldLabel(field: SemanticFieldMeta): string {
  return `${field.displayName || field.fieldCode} (${field.fieldCode})`;
}

function selectView(view: SemanticViewDefinition): void {
  selectedCode.value = view.viewCode;
  filterField.value = '';
  filterOperator.value = '=';
  filterValue.value = '';
  sortField.value = '';
  sortDirection.value = 'DESC';
  pageNo.value = '1';
  pageSize.value = '20';
  result.value = null;
  queryError.value = null;
  exportError.value = null;
  exportReceipt.value = null;
}

async function loadViews(): Promise<void> {
  viewsLoading.value = true;
  listError.value = null;
  try {
    const list = await listSemanticViews();
    views.value = Array.isArray(list) ? list : [];
    if (views.value.length > 0 && !views.value.some((v) => v.viewCode === selectedCode.value)) {
      selectView(views.value[0]);
    }
  } catch (error) {
    listError.value = error instanceof Error ? error.message : String(error);
  } finally {
    viewsLoading.value = false;
  }
}

function buildFilters(): SemanticFilterCondition[] {
  const field = filterField.value.trim();
  const raw = filterValue.value.trim();
  if (!field || !raw) {
    return [];
  }
  let value: unknown = raw;
  if (filterOperator.value === 'IN' || filterOperator.value === 'NOT_IN') {
    value = raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  } else if (filterOperator.value === 'BETWEEN') {
    value = raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }
  return [{ field, operator: filterOperator.value, value }];
}

function buildSorts(): SemanticSortCondition[] {
  const field = sortField.value.trim();
  if (!field) {
    return [];
  }
  return [{ field, direction: sortDirection.value }];
}

function buildRequestBody(): {
  filters: SemanticFilterCondition[];
  sorts: SemanticSortCondition[];
  pageNo: number;
  pageSize: number;
} {
  const parsedPageNo = Number.parseInt(pageNo.value, 10);
  const parsedPageSize = Number.parseInt(pageSize.value, 10);
  return {
    filters: buildFilters(),
    sorts: buildSorts(),
    pageNo: Number.isFinite(parsedPageNo) && parsedPageNo > 0 ? parsedPageNo : 1,
    pageSize: Number.isFinite(parsedPageSize) && parsedPageSize > 0 ? parsedPageSize : 20,
  };
}

async function runQuery(): Promise<void> {
  if (!selectedView.value) {
    return;
  }
  querying.value = true;
  queryError.value = null;
  try {
    result.value = await querySemanticView(selectedView.value.viewCode, buildRequestBody());
  } catch (error) {
    queryError.value = error instanceof Error ? error.message : String(error);
  } finally {
    querying.value = false;
  }
}

async function runExport(): Promise<void> {
  if (!selectedView.value) {
    return;
  }
  exporting.value = true;
  exportError.value = null;
  exportReceipt.value = null;
  try {
    exportReceipt.value = await exportSemanticView(selectedView.value.viewCode, {
      ...buildRequestBody(),
      fileType: fileType.value,
      exportName: `${selectedView.value.viewName || selectedView.value.viewCode}-导出`,
    });
  } catch (error) {
    exportError.value = error instanceof Error ? error.message : String(error);
  } finally {
    exporting.value = false;
  }
}

const resultColumns = computed<FinanceTableColumn<Record<string, unknown>>[]>(() => {
  const columns: FinanceTableColumn<Record<string, unknown>>[] = [];
  const meta: SemanticColumnMeta[] = result.value?.columns ?? [];
  for (const column of meta) {
    columns.push({
      key: column.name,
      title: column.label || column.name,
      minWidth: column.width ?? 120,
    });
    if (column.dictCode) {
      columns.push({
        key: `${column.name}Label`,
        title: `${column.label || column.name}翻译`,
        minWidth: 120,
      });
    }
  }
  return columns;
});

const resultRows = computed<Record<string, unknown>[]>(() =>
  (result.value?.items ?? []).map((row, index) => ({ __rowId: index, ...row })),
);

onMounted(() => {
  void loadViews();
});
</script>

<template>
  <section class="semantic-page" data-testid="semantic-view-page">
    <aside class="semantic-list">
      <header class="semantic-list__header">
        <div>
          <h2 class="semantic-list__title">语义视图</h2>
          <p class="semantic-list__subtitle">声明式查询与导出配置</p>
        </div>
        <ElButton
          size="small"
          :loading="viewsLoading"
          data-testid="refresh-semantic-views"
          @click="loadViews"
        >
          刷新
        </ElButton>
      </header>
      <ElAlert
        v-if="listError"
        type="error"
        :closable="false"
        :title="`语义视图加载失败：${listError}`"
        data-testid="semantic-list-error"
      />
      <div v-if="viewsLoading" class="semantic-list__loading">加载中...</div>
      <ul v-else class="semantic-list__items" data-testid="semantic-view-list">
        <li
          v-for="view in views"
          :key="view.viewCode"
          class="semantic-list__item"
          :class="{ 'semantic-list__item--active': view.viewCode === selectedCode }"
          :data-view-code="view.viewCode"
          @click="selectView(view)"
        >
          <div class="semantic-list__code">{{ view.viewCode }}</div>
          <div class="semantic-list__name">{{ view.viewName || '-' }}</div>
          <div class="semantic-list__meta">
            <StatusTag
              :value="view.datasource === 'clickhouse' ? 'WARN' : 'INFO'"
              :label="view.datasource"
              :type="view.datasource === 'clickhouse' ? 'warning' : 'primary'"
            />
            <span>{{ view.tableName }}</span>
          </div>
        </li>
        <li v-if="views.length === 0" class="semantic-list__empty">暂无语义视图</li>
      </ul>
    </aside>

    <div class="semantic-detail">
      <div v-if="!selectedView" class="semantic-detail__placeholder">
        请选择左侧语义视图进行预览试跑
      </div>
      <template v-else>
        <header class="semantic-detail__header">
          <div>
            <h3 class="semantic-detail__title">{{ selectedView.viewName || selectedView.viewCode }}</h3>
            <p class="semantic-detail__desc">
              {{ selectedView.viewCode }} · {{ selectedView.tableName }}
              <template v-if="selectedView.description"> · {{ selectedView.description }}</template>
            </p>
          </div>
          <StatusTag
            :value="selectedView.status || 'ACTIVE'"
            :label="selectedView.status || 'ACTIVE'"
            :type="selectedView.exportEnabled === false ? 'warning' : 'success'"
          />
        </header>

        <section class="semantic-detail__section">
          <h4 class="semantic-detail__section-title">字段配置</h4>
          <div class="semantic-fields" data-testid="semantic-field-list">
            <span
              v-for="field in selectedView.fields ?? []"
              :key="field.fieldCode"
              class="semantic-field"
              :data-field-code="field.fieldCode"
            >
              {{ fieldLabel(field) }}
              <em>{{ field.fieldType }}</em>
              <em v-if="field.dictCode">字典:{{ field.dictCode }}</em>
              <em v-if="field.fieldType === 'DECIMAL'">精度:{{ field.scale ?? 2 }}</em>
            </span>
          </div>
          <p class="semantic-detail__meta">
            数据源：{{ selectedView.datasource }} · 权限：{{ selectedView.requiredPermission || '无' }}
            · 默认排序：{{ selectedView.defaultSort || '-' }}
            · 导出：{{ selectedView.exportEnabled === false ? '关闭' : '开启' }}
            · 版本：{{ selectedView.versionNo ?? 1 }}
          </p>
        </section>

        <section class="semantic-detail__section">
          <h4 class="semantic-detail__section-title">预览试跑</h4>
          <div class="semantic-controls">
            <ElSelect
              v-model="filterField"
              size="small"
              clearable
              placeholder="筛选字段"
              class="semantic-controls__field"
              data-testid="semantic-filter-field"
            >
              <ElOption
                v-for="field in filterableFields"
                :key="field.fieldCode"
                :label="fieldLabel(field)"
                :value="field.fieldCode"
              />
            </ElSelect>
            <ElSelect
              v-model="filterOperator"
              size="small"
              class="semantic-controls__operator"
              data-testid="semantic-filter-operator"
            >
              <ElOption label="等于" value="=" />
              <ElOption label="不等于" value="!=" />
              <ElOption label="包含" value="CONTAINS" />
              <ElOption label="大于" value=">" />
              <ElOption label="大于等于" value=">=" />
              <ElOption label="小于" value="<" />
              <ElOption label="小于等于" value="<=" />
              <ElOption label="IN" value="IN" />
              <ElOption label="BETWEEN" value="BETWEEN" />
            </ElSelect>
            <ElInput
              v-model="filterValue"
              size="small"
              clearable
              placeholder="筛选值（IN/BETWEEN 用逗号分隔）"
              class="semantic-controls__value"
              data-testid="semantic-filter-value"
            />
            <ElSelect
              v-model="sortField"
              size="small"
              clearable
              placeholder="排序字段"
              class="semantic-controls__field"
              data-testid="semantic-sort-field"
            >
              <ElOption
                v-for="field in selectedView.fields ?? []"
                :key="field.fieldCode"
                :label="fieldLabel(field)"
                :value="field.fieldCode"
              />
            </ElSelect>
            <ElSelect
              v-model="sortDirection"
              size="small"
              class="semantic-controls__operator"
              data-testid="semantic-sort-direction"
            >
              <ElOption label="降序" value="DESC" />
              <ElOption label="升序" value="ASC" />
            </ElSelect>
            <ElInput
              v-model="pageNo"
              size="small"
              placeholder="页码"
              class="semantic-controls__page"
              data-testid="semantic-page-no"
            />
            <ElInput
              v-model="pageSize"
              size="small"
              placeholder="页大小"
              class="semantic-controls__page"
              data-testid="semantic-page-size"
            />
            <ElSelect
              v-model="fileType"
              size="small"
              class="semantic-controls__operator"
              data-testid="semantic-file-type"
            >
              <ElOption label="CSV" value="CSV" />
              <ElOption label="XLSX" value="XLSX" />
            </ElSelect>
          </div>
          <div class="semantic-detail__actions">
            <ElButton
              type="primary"
              size="small"
              :loading="querying"
              data-testid="run-semantic-query"
              @click="runQuery"
            >
              试跑
            </ElButton>
            <ElButton
              size="small"
              :loading="exporting"
              :disabled="selectedView.exportEnabled === false"
              data-testid="export-semantic-view"
              @click="runExport"
            >
              导出
            </ElButton>
          </div>
        </section>

        <ElAlert
          v-if="queryError"
          type="error"
          :closable="false"
          :title="`试跑失败：${queryError}`"
          data-testid="semantic-query-error"
        />
        <ElAlert
          v-if="exportError"
          type="error"
          :closable="false"
          :title="`导出失败：${exportError}`"
          data-testid="semantic-export-error"
        />
        <ElAlert
          v-if="exportReceipt"
          type="success"
          :closable="false"
          :title="`导出任务已提交：${exportReceipt.taskId}`"
          :description="`状态：${exportReceipt.state}，请前往下载中心查看结果`"
          data-testid="semantic-export-receipt"
        />

        <section v-if="result" class="semantic-detail__section" data-testid="semantic-query-result">
          <h4 class="semantic-detail__section-title">试跑结果</h4>
          <p class="semantic-detail__meta" data-testid="semantic-total">
            总行数 {{ result.total }} · 第 {{ result.pageNo }} 页 · 每页 {{ result.pageSize }} 条
          </p>
          <FinanceTable
            table-id="semantic-result-table"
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
.semantic-page {
  display: flex;
  gap: 12px;
  min-height: 560px;
  padding: 16px;
  color: var(--fin-text);
  background: var(--fin-bg);
}

.semantic-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 300px;
  flex: 0 0 300px;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.semantic-list__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.semantic-list__title,
.semantic-detail__title {
  margin: 0;
  font-size: 16px;
}

.semantic-list__subtitle,
.semantic-detail__desc,
.semantic-detail__meta {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.semantic-list__loading,
.semantic-list__empty,
.semantic-detail__placeholder {
  padding: 16px;
  color: var(--fin-text-secondary);
  font-size: 13px;
}

.semantic-list__items {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow: auto;
}

.semantic-list__item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  cursor: pointer;
}

.semantic-list__item:hover {
  background: var(--fin-table-row-hover);
}

.semantic-list__item--active {
  border-color: var(--fin-primary);
  background: var(--fin-primary-soft);
}

.semantic-list__code {
  font-size: 13px;
  font-weight: 600;
}

.semantic-list__name {
  font-size: 12px;
}

.semantic-list__meta {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.semantic-detail {
  flex: 1;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.semantic-detail__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.semantic-detail__section {
  margin-top: 14px;
}

.semantic-detail__section-title {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 600;
}

.semantic-fields {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.semantic-field {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  font-size: 12px;
}

.semantic-field em {
  color: var(--fin-text-secondary);
  font-style: normal;
}

.semantic-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.semantic-controls__field {
  width: 190px;
}

.semantic-controls__operator {
  width: 110px;
}

.semantic-controls__value {
  width: 220px;
}

.semantic-controls__page {
  width: 80px;
}

.semantic-detail__actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
  margin-bottom: 10px;
}
</style>
