<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { ElAlert, ElButton, ElPagination } from 'element-plus';
import {
  FinanceTable,
  StatusTag,
  type FinanceTableColumn,
} from '@risk-platform/shared-ui';
import {
  SAMPLE_A_PLUGIN_ID,
  SAMPLE_A_TARGET_TABLE,
  listEtlLogs,
  listPlugins,
  pageRecords,
  triggerEtl,
  type EtlLogView,
  type PluginConflict,
  type PluginDescriptorView,
} from '../api/datamidApi';

const plugins = ref<PluginDescriptorView[]>([]);
const pluginDir = ref('');
const conflicts = ref<PluginConflict[]>([]);
const loadError = ref<string | null>(null);
const pluginsLoading = ref(false);

const logs = ref<EtlLogView[]>([]);
const logsLoading = ref(false);
const logPage = ref(1);
const logPageSize = ref(10);
const logTotal = ref(0);
const logsError = ref<string | null>(null);

const triggeringId = ref<string | null>(null);
const triggerMessage = ref<string | null>(null);
const triggerError = ref<string | null>(null);

const pluginColumns: FinanceTableColumn<PluginDescriptorView>[] = [
  { key: 'pluginId', title: '插件 ID', width: 200, fixed: 'left', sortable: true },
  { key: 'pluginName', title: '插件名称', width: 180 },
  { key: 'pluginVersion', title: '版本', width: 100 },
  { key: 'pluginKind', title: '类型', width: 150 },
  { key: 'sourceType', title: '来源', width: 110 },
  { key: 'artifactLocation', title: '加载位置', width: 320 },
  { key: 'enabled', title: '状态', width: 90 },
  { key: 'actions', title: '操作', width: 120, fixed: 'right', sortable: false },
];

const logColumns: FinanceTableColumn<EtlLogView>[] = [
  { key: 'logId', title: '日志 ID / 任务 ID', width: 180, fixed: 'left' },
  { key: 'source', title: '来源表', width: 160 },
  { key: 'name', title: '队列 / 任务名', width: 150 },
  { key: 'taskType', title: '任务类型', width: 110 },
  { key: 'status', title: '状态', width: 110 },
  {
    key: 'progressPercent',
    title: '进度',
    width: 90,
    align: 'right',
    formatter: (value: unknown) => (value === null || value === undefined ? '-' : `${value}%`),
  },
  { key: 'startedAt', title: '开始时间', width: 170 },
  { key: 'endedAt', title: '结束/更新时间', width: 170 },
  {
    key: 'successCount',
    title: '成功行数',
    width: 100,
    align: 'right',
    formatter: (value: unknown) => (value === null || value === undefined ? '-' : String(value)),
  },
  {
    key: 'failedCount',
    title: '失败行数',
    width: 100,
    align: 'right',
    formatter: (value: unknown) => (value === null || value === undefined ? '-' : String(value)),
  },
  { key: 'message', title: '错误/诊断信息', width: 260 },
];

function sourceTypeLabel(sourceType: string | null | undefined): string {
  if (sourceType === 'EXTERNAL_JAR') {
    return '外部 JAR';
  }
  if (sourceType === 'BUILTIN') {
    return '内置';
  }
  return sourceType ?? '-';
}

async function loadPlugins(): Promise<void> {
  pluginsLoading.value = true;
  loadError.value = null;
  try {
    const response = await listPlugins();
    plugins.value = response?.plugins ?? [];
    conflicts.value = response?.conflicts ?? [];
    pluginDir.value = response?.pluginDir ?? '';
    loadError.value = response?.loadError ?? null;
  } catch (error) {
    plugins.value = [];
    conflicts.value = [];
    loadError.value = error instanceof Error ? error.message : String(error);
  } finally {
    pluginsLoading.value = false;
  }
}

async function loadLogs(page = logPage.value): Promise<void> {
  logsLoading.value = true;
  logsError.value = null;
  try {
    const response = await listEtlLogs({ page, pageSize: logPageSize.value });
    logs.value = pageRecords(response);
    logTotal.value = response?.total ?? logs.value.length;
    logPage.value = response?.page ?? page;
    logPageSize.value = response?.pageSize ?? logPageSize.value;
  } catch (error) {
    logs.value = [];
    logsError.value = error instanceof Error ? error.message : String(error);
  } finally {
    logsLoading.value = false;
  }
}

async function handlePageChange(nextPage: number): Promise<void> {
  await loadLogs(nextPage);
}

async function triggerPlugin(
  pluginId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  triggeringId.value = pluginId;
  triggerError.value = null;
  triggerMessage.value = null;
  try {
    const response = await triggerEtl(pluginId, payload);
    triggerMessage.value = `已触发 ${pluginId}${response.taskId ? `，任务 ID：${response.taskId}` : ''}`;
    await loadLogs(1);
  } catch (error) {
    triggerError.value = error instanceof Error ? error.message : String(error);
  } finally {
    triggeringId.value = null;
  }
}

function triggerSampleA(): Promise<void> {
  return triggerPlugin(SAMPLE_A_PLUGIN_ID, {
    sourceRef: SAMPLE_A_TARGET_TABLE,
    targetTable: SAMPLE_A_TARGET_TABLE,
    taskId: `SAMPLE_A_${SAMPLE_A_TARGET_TABLE}_${Date.now()}`,
  });
}

function triggerRowPlugin(plugin: PluginDescriptorView): Promise<void> {
  return triggerPlugin(plugin.pluginId, { sourceRef: SAMPLE_A_TARGET_TABLE });
}

onMounted(() => {
  void Promise.all([loadPlugins(), loadLogs(1)]);
});
</script>

<template>
  <section class="etl-page" data-testid="etl-plugin-page">
    <header class="etl-page__header">
      <div>
        <h2 class="etl-page__title">ETL 插件与跑批</h2>
        <p class="etl-page__subtitle" data-testid="plugin-dir">
          外部插件目录：{{ pluginDir || './plugins' }} · 已加载 {{ plugins.length }} 个插件
        </p>
      </div>
      <div class="etl-page__actions">
        <ElButton
          type="primary"
          size="small"
          :loading="triggeringId === SAMPLE_A_PLUGIN_ID"
          data-testid="trigger-sample-a"
          @click="triggerSampleA"
        >
          触发样本A（DWD_AST_INFO）
        </ElButton>
        <ElButton size="small" :loading="pluginsLoading" @click="loadPlugins">刷新插件</ElButton>
      </div>
    </header>

    <ElAlert
      v-if="loadError"
      type="error"
      :closable="false"
      :title="`插件加载异常：${loadError}`"
      data-testid="plugin-load-error"
    />
    <ElAlert
      v-for="conflict in conflicts"
      :key="conflict.pluginId"
      type="warning"
      :closable="false"
      :title="`插件冲突诊断：${conflict.pluginId}`"
      :description="conflict.message"
      data-testid="plugin-conflict-warning"
    />
    <ElAlert
      v-if="triggerError"
      type="error"
      :closable="false"
      :title="`触发失败：${triggerError}`"
      data-testid="etl-trigger-error"
    />
    <ElAlert
      v-if="triggerMessage"
      type="success"
      :closable="false"
      :title="triggerMessage"
      data-testid="etl-trigger-message"
    />

    <section class="etl-section">
      <h3 class="etl-section__title">插件元信息</h3>
      <FinanceTable
        table-id="etl-plugin-table"
        row-key="pluginId"
        :columns="pluginColumns"
        :data="plugins"
        :loading="pluginsLoading"
        :height="300"
      >
        <template #cell-sourceType="{ row }">
          <StatusTag
            value="INFO"
            :label="sourceTypeLabel(row.sourceType)"
            :type="row.sourceType === 'EXTERNAL_JAR' ? 'warning' : 'primary'"
          />
        </template>
        <template #cell-enabled="{ row }">
          <StatusTag :value="row.enabled ? 'ENABLED' : 'DISABLED'" />
        </template>
        <template #cell-actions="{ row }">
          <ElButton
            type="primary"
            size="small"
            plain
            :loading="triggeringId === row.pluginId"
            :data-testid="`trigger-plugin-${row.pluginId}`"
            @click.stop="triggerRowPlugin(row)"
          >
            触发
          </ElButton>
        </template>
      </FinanceTable>
    </section>

    <section class="etl-section">
      <h3 class="etl-section__title">执行日志</h3>
      <ElAlert
        v-if="logsError"
        type="error"
        :closable="false"
        :title="`执行日志加载失败：${logsError}`"
        data-testid="etl-logs-error"
      />
      <FinanceTable
        table-id="etl-log-table"
        row-key="logId"
        :columns="logColumns"
        :data="logs"
        :loading="logsLoading"
        :height="320"
      >
        <template #cell-status="{ row }">
          <StatusTag :value="row.status" />
        </template>
      </FinanceTable>
      <div class="etl-pagination">
        <ElPagination
          background
          size="small"
          layout="total, prev, pager, next"
          :current-page="logPage"
          :page-size="logPageSize"
          :total="logTotal"
          data-testid="etl-log-pagination"
          @current-change="handlePageChange"
        />
      </div>
    </section>
  </section>
</template>

<style scoped>
.etl-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  color: var(--fin-text);
  background: var(--fin-bg);
}

.etl-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.etl-page__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.etl-page__subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.etl-page__actions {
  display: flex;
  gap: 8px;
}

.etl-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.etl-section__title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}

.etl-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 4px;
}
</style>
