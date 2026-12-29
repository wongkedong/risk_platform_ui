<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ElAlert, ElButton } from 'element-plus';
import {
  FinanceTable,
  StatusTag,
  type FinanceTableColumn,
} from '@risk-platform/shared-ui';
import {
  listDatasources,
  testDatasource,
  type DatasourceTestResult,
  type DatasourceView,
} from '../api/datamidApi';

interface DatasourceRow extends DatasourceView {
  testResult?: DatasourceTestResult | null;
  testError?: string | null;
}

const rows = ref<DatasourceRow[]>([]);
const loading = ref(false);
const errorMessage = ref<string | null>(null);
const testingId = ref<string | null>(null);

function maskJdbcUrl(url: string | null | undefined): string {
  if (!url) {
    return '-';
  }
  return url.replace(/\/\/[^:/@]+:[^@/]+@/, '//***:***@');
}

const columns: FinanceTableColumn<DatasourceRow>[] = [
  { key: 'id', title: '数据源 ID', width: 160, fixed: 'left', sortable: true },
  { key: 'name', title: '数据源名称', width: 180 },
  { key: 'type', title: '类型', width: 110 },
  {
    key: 'jdbcUrl',
    title: '连接串（脱敏）',
    width: 300,
    formatter: (value: unknown) => maskJdbcUrl(typeof value === 'string' ? value : ''),
  },
  { key: 'username', title: '账号', width: 150 },
  {
    key: 'connectionPool',
    title: '连接池（最大/最小）',
    width: 160,
    formatter: (_value: unknown, row: DatasourceRow) => `${row.maxConnections} / ${row.minConnections}`,
  },
  {
    key: 'readOnly',
    title: '只读',
    width: 90,
    formatter: (_value: unknown, row: DatasourceRow) => (row.readOnly ? '是' : '否'),
  },
  {
    key: 'hasPassword',
    title: '密码凭据',
    width: 120,
    formatter: (_value: unknown, row: DatasourceRow) => (row.hasPassword ? '已配置' : '未配置'),
  },
  { key: 'testResult', title: '连通性', width: 150 },
  { key: 'actions', title: '操作', width: 140, fixed: 'right', sortable: false },
];

const datasourceCount = computed(() => rows.value.length);

async function loadDatasources(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const previous = new Map(rows.value.map((row) => [row.id, row]));
    const list = await listDatasources();
    rows.value = (list ?? []).map((item) => {
      const old = previous.get(item.id);
      return {
        ...item,
        testResult: old?.testResult ?? null,
        testError: old?.testError ?? null,
      };
    });
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error);
  } finally {
    loading.value = false;
  }
}

async function probe(row: DatasourceRow): Promise<void> {
  testingId.value = row.id;
  row.testError = null;
  try {
    const result = await testDatasource(row.id);
    row.testResult = result;
  } catch (error) {
    row.testResult = null;
    row.testError = error instanceof Error ? error.message : String(error);
  } finally {
    testingId.value = null;
  }
}

function probeLabel(row: DatasourceRow): string {
  if (testingId.value === row.id) {
    return '探测中...';
  }
  return row.testResult ? '重新探测' : '连通性探测';
}

onMounted(() => {
  void loadDatasources();
});
</script>

<template>
  <section class="datamid-page" data-testid="datasource-page">
    <header class="datamid-page__header">
      <div>
        <h2 class="datamid-page__title">数据源管理</h2>
        <p class="datamid-page__subtitle">
          共 {{ datasourceCount }} 个数据源，密码字段仅返回是否配置标记（脱敏）。
        </p>
      </div>
      <ElButton size="small" :loading="loading" data-testid="refresh-datasources" @click="loadDatasources">
        刷新
      </ElButton>
    </header>

    <ElAlert
      v-if="errorMessage"
      class="datamid-page__alert"
      type="error"
      :closable="false"
      :title="`数据源加载失败：${errorMessage}`"
      data-testid="datasource-error"
    />

    <FinanceTable
      table-id="datasource-table"
      row-key="id"
      :columns="columns"
      :data="rows"
      :loading="loading"
      :height="420"
    >
      <template #cell-testResult="{ row }">
        <StatusTag
          v-if="row.testResult"
          :value="row.testResult.reachable ? 'SUCCESS' : 'FAILED'"
          :label="row.testResult.reachable ? '可达' : '不可达'"
          :type="row.testResult.reachable ? 'success' : 'danger'"
        />
        <StatusTag v-else-if="row.testError" value="FAILED" label="探测异常" />
        <span v-else class="datamid-muted">未探测</span>
      </template>
      <template #cell-actions="{ row }">
        <ElButton
          size="small"
          type="primary"
          plain
          :loading="testingId === row.id"
          :data-testid="`probe-datasource-${row.id}`"
          @click.stop="probe(row)"
        >
          {{ probeLabel(row) }}
        </ElButton>
      </template>
    </FinanceTable>

    <div v-if="rows.length > 0" class="datamid-probe-results" data-testid="datasource-probe-results">
      <div
        v-for="row in rows.filter((item) => item.testResult)"
        :key="row.id"
        class="datamid-probe-result"
        :data-testid="`probe-result-${row.id}`"
      >
        <span class="datamid-probe-result__name">{{ row.name }}</span>
        <StatusTag
          :value="row.testResult?.reachable ? 'SUCCESS' : 'FAILED'"
          :label="row.testResult?.reachable ? '连通正常' : '连接失败'"
          :type="row.testResult?.reachable ? 'success' : 'danger'"
        />
        <span class="datamid-probe-result__latency">
          延迟 {{ row.testResult?.latencyMs ?? 0 }} ms
        </span>
        <span v-if="row.testResult?.message" class="datamid-muted">
          {{ row.testResult.message }}
        </span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.datamid-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  color: var(--fin-text);
  background: var(--fin-bg);
}

.datamid-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.datamid-page__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.datamid-page__subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.datamid-muted {
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.datamid-probe-results {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.datamid-probe-result {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
}

.datamid-probe-result__name {
  min-width: 140px;
  font-weight: 500;
}

.datamid-probe-result__latency {
  color: var(--fin-text-secondary);
  font-variant-numeric: tabular-nums;
}
</style>
