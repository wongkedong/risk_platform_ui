<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ElAlert, ElButton, ElDrawer, ElMessageBox, ElPagination, ElProgress } from 'element-plus';
import {
  FinanceTable,
  StatusTag,
  useTaskProgress,
  type FinanceTableColumn,
  type TaskProgressEvent,
} from '@risk-platform/shared-ui';
import {
  cancelAclTask,
  listAclTasks,
  pageRecords,
  type AclTaskSummary,
} from '../api/datamidApi';

const tasks = ref<AclTaskSummary[]>([]);
const loading = ref(false);
const errorMessage = ref<string | null>(null);
const page = ref(1);
const pageSize = ref(10);
const total = ref(0);

const drawerVisible = ref(false);
const selectedTask = ref<AclTaskSummary | null>(null);
const cancelingId = ref<string | null>(null);
const actionMessage = ref<string | null>(null);

function canCancelState(state: string | null | undefined): boolean {
  const normalized = (state ?? '').toUpperCase();
  return normalized === 'QUEUED' || normalized === 'RUNNING';
}

function clampPercent(value: number | null | undefined): number {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return Math.max(0, Math.min(100, numeric));
}

const columns: FinanceTableColumn<AclTaskSummary>[] = [
  { key: 'taskId', title: '任务 ID', width: 200, fixed: 'left' },
  { key: 'queueName', title: '队列', width: 130 },
  { key: 'taskType', title: '任务类型', width: 130 },
  { key: 'state', title: '状态', width: 120 },
  {
    key: 'progressPercent',
    title: '进度',
    width: 90,
    align: 'right',
    formatter: (value: unknown) => `${value ?? 0}%`,
  },
  { key: 'createdAt', title: '创建时间', width: 170 },
  { key: 'updatedAt', title: '更新时间', width: 170 },
  { key: 'errorMessage', title: '错误信息', width: 220 },
  { key: 'actions', title: '操作', width: 110, fixed: 'right', sortable: false },
];

async function loadTasks(targetPage = page.value): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const response = await listAclTasks({ page: targetPage, pageSize: pageSize.value });
    tasks.value = pageRecords(response);
    total.value = response?.total ?? tasks.value.length;
    page.value = response?.page ?? targetPage;
    pageSize.value = response?.pageSize ?? pageSize.value;
  } catch (error) {
    tasks.value = [];
    errorMessage.value = error instanceof Error ? error.message : String(error);
  } finally {
    loading.value = false;
  }
}

function handleTerminal(event: TaskProgressEvent): void {
  if (selectedTask.value && selectedTask.value.taskId === event.taskId) {
    selectedTask.value = {
      ...selectedTask.value,
      state: event.state ?? 'SUCCEEDED',
      progressPercent: event.progressPercent ?? 100,
    };
  }
  void loadTasks();
}

const {
  state: progressState,
  events: progressEvents,
  connected,
  terminal,
} = useTaskProgress({
  taskId: () => selectedTask.value?.taskId ?? '',
  onTerminal: handleTerminal,
});

const displayState = computed(() => progressState.value.state || selectedTask.value?.state || '');

const displayProgress = computed(() => {
  const hasLiveEvent = progressState.value.state !== '' || progressState.value.terminal;
  if (hasLiveEvent) {
    return clampPercent(progressState.value.progressPercent);
  }
  return clampPercent(selectedTask.value?.progressPercent);
});

const progressStatus = computed<'success' | 'exception' | 'warning' | undefined>(() => {
  const state = displayState.value.toUpperCase();
  if (state === 'SUCCEEDED') {
    return 'success';
  }
  if (state === 'FAILED' || state === 'TIMEOUT' || state === 'CANCELLED') {
    return 'exception';
  }
  if (state === 'CANCELLING') {
    return 'warning';
  }
  return undefined;
});

const canCancelLive = computed(
  () =>
    canCancelState(displayState.value) &&
    !progressState.value.terminal &&
    cancelingId.value === null,
);

function openDetail(task: AclTaskSummary): void {
  actionMessage.value = null;
  selectedTask.value = { ...task };
  drawerVisible.value = true;
}

function handleDrawerClosed(): void {
  drawerVisible.value = false;
  selectedTask.value = null;
}

async function handlePageChange(nextPage: number): Promise<void> {
  await loadTasks(nextPage);
}

async function requestCancel(task: AclTaskSummary): Promise<void> {
  if (!canCancelState(task.state) && !(selectedTask.value?.taskId === task.taskId && canCancelLive.value)) {
    return;
  }
  try {
    await ElMessageBox.confirm(
      `确认中止任务 ${task.taskId} 吗？中止后任务无法恢复。`,
      '中止确认',
      {
        confirmButtonText: '确认中止',
        cancelButtonText: '取消',
        type: 'warning',
      },
    );
  } catch {
    return;
  }
  cancelingId.value = task.taskId;
  errorMessage.value = null;
  try {
    await cancelAclTask(task.taskId, 'manual cancel from datamid-admin');
    actionMessage.value = `已提交中止请求：${task.taskId}`;
    if (selectedTask.value?.taskId === task.taskId) {
      selectedTask.value = { ...selectedTask.value, state: 'CANCELLING' };
    }
    await loadTasks();
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error);
  } finally {
    cancelingId.value = null;
  }
}

onMounted(() => {
  void loadTasks(1);
});
</script>

<template>
  <section class="acl-page" data-testid="acl-task-monitor-page">
    <header class="acl-page__header">
      <div>
        <h2 class="acl-page__title">ACL 异步任务监控</h2>
        <p class="acl-page__subtitle">
          统一 8 态任务列表，点击任务查看 SSE 实时进度与阶段日志。
        </p>
      </div>
      <ElButton size="small" :loading="loading" @click="loadTasks()">刷新</ElButton>
    </header>

    <ElAlert
      v-if="errorMessage"
      type="error"
      :closable="false"
      :title="`任务操作失败：${errorMessage}`"
      data-testid="acl-task-error"
    />
    <ElAlert
      v-if="actionMessage"
      type="success"
      :closable="false"
      :title="actionMessage"
      data-testid="acl-task-action-message"
    />

    <FinanceTable
      table-id="acl-task-table"
      row-key="taskId"
      :columns="columns"
      :data="tasks"
      :loading="loading"
      :height="380"
      @row-click="openDetail"
    >
      <template #cell-state="{ row }">
        <StatusTag :value="row.state" />
      </template>
      <template #cell-actions="{ row }">
        <ElButton
          size="small"
          type="danger"
          plain
          :disabled="!canCancelState(row.state) || cancelingId === row.taskId"
          :loading="cancelingId === row.taskId"
          :data-testid="`row-cancel-${row.taskId}`"
          @click.stop="requestCancel(row)"
        >
          中止
        </ElButton>
      </template>
    </FinanceTable>

    <div class="acl-pagination">
      <ElPagination
        background
        size="small"
        layout="total, prev, pager, next"
        :current-page="page"
        :page-size="pageSize"
        :total="total"
        data-testid="acl-task-pagination"
        @current-change="handlePageChange"
      />
    </div>

    <ElDrawer
      v-model="drawerVisible"
      title="任务详情"
      size="520px"
      :append-to-body="false"
      data-testid="acl-task-drawer"
      @closed="handleDrawerClosed"
    >
      <div v-if="selectedTask" class="acl-drawer" data-testid="acl-task-drawer-content">
        <div class="acl-drawer__row">
          <span class="acl-drawer__label">任务 ID</span>
          <span data-testid="drawer-task-id">{{ selectedTask.taskId }}</span>
        </div>
        <div class="acl-drawer__row">
          <span class="acl-drawer__label">队列 / 类型</span>
          <span>{{ selectedTask.queueName }} / {{ selectedTask.taskType || '-' }}</span>
        </div>
        <div class="acl-drawer__row">
          <span class="acl-drawer__label">当前状态</span>
          <StatusTag :value="displayState" data-testid="drawer-task-state" />
          <span class="acl-drawer__phase" data-testid="drawer-task-phase">
            阶段：{{ progressState.phase || '-' }}
          </span>
        </div>
        <div class="acl-drawer__progress">
          <ElProgress
            :percentage="displayProgress"
            :status="progressStatus"
            data-testid="drawer-task-progress"
          />
        </div>
        <div class="acl-drawer__row">
          <span class="acl-drawer__label">实时通道</span>
          <span data-testid="drawer-sse-status">
            {{ terminal ? '已终止' : connected ? '已连接' : '未连接' }}
          </span>
          <span class="acl-drawer__message">{{ progressState.message || selectedTask.errorMessage || '' }}</span>
        </div>
        <div class="acl-drawer__actions">
          <ElButton
            type="danger"
            size="small"
            :disabled="!canCancelLive"
            :loading="cancelingId === selectedTask.taskId"
            data-testid="cancel-task-button"
            @click="requestCancel(selectedTask)"
          >
            {{ cancelingId === selectedTask.taskId ? '中止中...' : '中止任务' }}
          </ElButton>
        </div>
        <section class="acl-drawer__logs">
          <h4 class="acl-drawer__logs-title">阶段日志</h4>
          <ul v-if="progressEvents.length > 0" class="acl-logs" data-testid="task-event-log">
            <li v-for="(event, index) in progressEvents" :key="`${event.seq ?? 'x'}-${index}`">
              [{{ event.seq ?? '-' }}] {{ event.type }} · {{ event.state || '-' }} ·
              {{ event.phase || '-' }} · {{ event.progressPercent ?? 0 }}%
              <span v-if="event.message"> · {{ event.message }}</span>
            </li>
          </ul>
          <div v-else class="acl-muted" data-testid="task-event-log-empty">等待事件流推送...</div>
        </section>
      </div>
    </ElDrawer>
  </section>
</template>

<style scoped>
.acl-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  color: var(--fin-text);
  background: var(--fin-bg);
}

.acl-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.acl-page__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.acl-page__subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.acl-pagination {
  display: flex;
  justify-content: flex-end;
}

.acl-drawer {
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: 13px;
}

.acl-drawer__row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.acl-drawer__label {
  min-width: 84px;
  color: var(--fin-text-secondary);
}

.acl-drawer__phase,
.acl-drawer__message,
.acl-muted {
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.acl-drawer__progress {
  padding: 4px 0;
}

.acl-drawer__logs-title {
  margin: 8px 0 6px;
  font-size: 13px;
  font-weight: 600;
}

.acl-logs {
  max-height: 220px;
  margin: 0;
  padding: 8px;
  overflow: auto;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface-muted);
  list-style: none;
  font-family: var(--fin-font-mono);
  font-size: 12px;
  line-height: 1.7;
}
</style>
