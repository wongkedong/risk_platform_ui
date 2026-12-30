<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ElAlert, ElButton, ElInput, ElOption, ElPagination, ElSelect } from 'element-plus';
import {
  FinanceTable,
  StatusTag,
  type FinanceTableColumn,
  type StatusTagType,
} from '@risk-platform/shared-ui';
import {
  evictCache,
  listCacheInvalidationLogs,
  pageRecords,
  type CacheEvictResult,
  type CacheInvalidationLog,
} from '../api/datamidApi';

const logs = ref<CacheInvalidationLog[]>([]);
const loading = ref(false);
const errorMessage = ref<string | null>(null);
const page = ref(1);
const pageSize = ref(10);
const total = ref(0);

const namespaceInput = ref('');
const levelInput = ref('ALL');
const appliedNamespace = ref('');
const appliedLevel = ref('ALL');

const evictNamespace = ref('default');
const evicting = ref(false);
const evictResult = ref<CacheEvictResult | null>(null);
const evictError = ref<string | null>(null);

const columns: FinanceTableColumn<CacheInvalidationLog>[] = [
  { key: 'id', title: 'ID', width: 80, fixed: 'left', align: 'right' },
  { key: 'eventId', title: '事件 ID', width: 220 },
  { key: 'eventType', title: '事件类型', width: 190 },
  { key: 'namespace', title: '命名空间', width: 130 },
  { key: 'invalidationLevel', title: '级别', width: 90 },
  { key: 'affectedTables', title: '影响表', width: 220 },
  { key: 'affectedDates', title: '影响日期', width: 150 },
  { key: 'modelRefs', title: '模型引用', width: 200 },
  { key: 'tags', title: '标签', width: 180 },
  {
    key: 'evictedCount',
    title: '清理条数',
    width: 100,
    align: 'right',
    formatter: (value: unknown) => String(value ?? 0),
  },
  {
    key: 'forcedEpoch',
    title: '强制 Epoch',
    width: 110,
    align: 'right',
    formatter: (value: unknown) => (value === null || value === undefined ? '-' : String(value)),
  },
  { key: 'reason', title: '原因', width: 220 },
  { key: 'createdAt', title: '发生时间', width: 170, fixed: 'right' },
];

const levelSummary = computed(() => {
  const counter: Record<string, number> = { L1: 0, L2: 0, L3: 0 };
  for (const log of logs.value) {
    const level = (log.invalidationLevel ?? '').toUpperCase();
    if (level in counter) {
      counter[level] += 1;
    }
  }
  return counter;
});

function levelTagType(level: string | null | undefined): StatusTagType {
  const normalized = (level ?? '').toUpperCase();
  if (normalized === 'L1') {
    return 'success';
  }
  if (normalized === 'L2') {
    return 'warning';
  }
  if (normalized === 'L3') {
    return 'danger';
  }
  return 'info';
}

async function loadLogs(targetPage = page.value): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const response = await listCacheInvalidationLogs({
      page: targetPage,
      pageSize: pageSize.value,
      namespace: appliedNamespace.value || undefined,
      level: appliedLevel.value === 'ALL' ? undefined : appliedLevel.value,
    });
    logs.value = pageRecords(response);
    total.value = response?.total ?? logs.value.length;
    page.value = response?.page ?? targetPage;
    pageSize.value = response?.pageSize ?? pageSize.value;
  } catch (error) {
    logs.value = [];
    errorMessage.value = error instanceof Error ? error.message : String(error);
  } finally {
    loading.value = false;
  }
}

async function applyFilters(): Promise<void> {
  appliedNamespace.value = namespaceInput.value.trim();
  appliedLevel.value = levelInput.value;
  await loadLogs(1);
}

async function resetFilters(): Promise<void> {
  namespaceInput.value = '';
  levelInput.value = 'ALL';
  appliedNamespace.value = '';
  appliedLevel.value = 'ALL';
  await loadLogs(1);
}

async function handlePageChange(nextPage: number): Promise<void> {
  await loadLogs(nextPage);
}

async function handleEvict(): Promise<void> {
  evicting.value = true;
  evictError.value = null;
  evictResult.value = null;
  try {
    const namespace = evictNamespace.value.trim() || 'default';
    evictResult.value = await evictCache(namespace);
    await loadLogs(1);
  } catch (error) {
    evictError.value = error instanceof Error ? error.message : String(error);
  } finally {
    evicting.value = false;
  }
}

onMounted(() => {
  void loadLogs(1);
});
</script>

<template>
  <section class="cache-page" data-testid="cache-audit-page">
    <header class="cache-page__header">
      <div>
        <h2 class="cache-page__title">缓存治理与失效审计</h2>
        <p class="cache-page__subtitle">
          当前页 L1={{ levelSummary.L1 }} / L2={{ levelSummary.L2 }} / L3={{ levelSummary.L3 }}，
          共 {{ total }} 条失效记录
        </p>
      </div>
      <ElButton size="small" :loading="loading" @click="loadLogs(1)">刷新</ElButton>
    </header>

    <ElAlert
      v-if="errorMessage"
      type="error"
      :closable="false"
      :title="`失效日志加载失败：${errorMessage}`"
      data-testid="cache-audit-error"
    />

    <div class="cache-toolbar">
      <div class="cache-toolbar__filters">
        <ElInput
          v-model="namespaceInput"
          size="small"
          placeholder="按命名空间筛选"
          clearable
          data-testid="cache-filter-namespace"
        />
        <ElSelect v-model="levelInput" size="small" class="cache-toolbar__level" data-testid="cache-filter-level">
          <ElOption label="全部级别" value="ALL" />
          <ElOption label="L1 精确失效" value="L1" />
          <ElOption label="L2 命名空间失效" value="L2" />
          <ElOption label="L3 全局 Epoch" value="L3" />
        </ElSelect>
        <ElButton size="small" type="primary" data-testid="cache-filter-apply" @click="applyFilters">
          查询
        </ElButton>
        <ElButton size="small" data-testid="cache-filter-reset" @click="resetFilters">重置</ElButton>
      </div>
      <div class="cache-toolbar__evict">
        <ElInput
          v-model="evictNamespace"
          size="small"
          placeholder="命名空间，如 default"
          data-testid="cache-evict-namespace"
        />
        <ElButton
          size="small"
          type="danger"
          plain
          :loading="evicting"
          data-testid="evict-cache-button"
          @click="handleEvict"
        >
          按命名空间清理缓存
        </ElButton>
      </div>
    </div>

    <ElAlert
      v-if="evictError"
      type="error"
      :closable="false"
      :title="`清理失败：${evictError}`"
      data-testid="cache-evict-error"
    />
    <ElAlert
      v-if="evictResult"
      type="success"
      :closable="false"
      :title="`已清理命名空间 ${evictResult.namespace}（${evictResult.level}，清理 ${evictResult.evicted} 条）`"
      data-testid="cache-evict-result"
    />

    <FinanceTable
      table-id="cache-audit-table"
      row-key="id"
      :columns="columns"
      :data="logs"
      :loading="loading"
      :height="400"
    >
      <template #cell-invalidationLevel="{ row }">
        <StatusTag
          :value="row.invalidationLevel"
          :label="row.invalidationLevel || '-'"
          :type="levelTagType(row.invalidationLevel)"
        />
      </template>
    </FinanceTable>

    <div class="cache-pagination">
      <ElPagination
        background
        size="small"
        layout="total, prev, pager, next"
        :current-page="page"
        :page-size="pageSize"
        :total="total"
        data-testid="cache-audit-pagination"
        @current-change="handlePageChange"
      />
    </div>
  </section>
</template>

<style scoped>
.cache-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  color: var(--fin-text);
  background: var(--fin-bg);
}

.cache-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.cache-page__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.cache-page__subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.cache-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.cache-toolbar__filters,
.cache-toolbar__evict {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.cache-toolbar__filters .el-input,
.cache-toolbar__evict .el-input {
  width: 180px;
  min-width: 180px;
}

.cache-toolbar__level {
  width: 170px;
}

.cache-pagination {
  display: flex;
  justify-content: flex-end;
}
</style>
