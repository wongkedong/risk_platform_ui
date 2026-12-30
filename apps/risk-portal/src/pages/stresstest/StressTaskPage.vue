<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  FinanceTable,
  QueryFilterBar,
  StatusTag,
  useTablePreference,
  useTaskProgress,
  type FinanceTableColumn,
} from '@risk-platform/shared-ui';
import {
  cancelStressTask,
  describeError,
  listStressScenarios,
  listStressTasks,
  listStressTemplates,
  submitStressTask,
  type StressScenarioView,
  type StressTaskView,
  type StressTemplateView,
} from '../../api/stresstestApi';

const router = useRouter();
const taskPreference = useTablePreference('stresstest-tasks');

const statusFilter = ref('');
const engineFilter = ref('');
const page = ref(1);
const pageSize = ref(20);
const total = ref(0);
const loading = ref(false);
const error = ref<string | null>(null);
const notice = ref<string | null>(null);

const tasks = ref<StressTaskView[]>([]);
const scenarios = ref<StressScenarioView[]>([]);
const templates = ref<StressTemplateView[]>([]);

const activeTaskId = ref('');
const lastReceiptState = ref('');

const {
  state: progressState,
  events: progressEvents,
  terminal: progressTerminal,
  stop: stopProgress,
} = useTaskProgress({
  taskId: () => activeTaskId.value,
  onTerminal: (event) => {
    lastReceiptState.value = event.state ?? progressState.value.state;
    void loadTasks();
  },
});

const taskStages = [
  { key: 'QUEUED', label: 'QUEUED' },
  { key: 'LOADING', label: 'LOADING' },
  { key: 'CALCULATING', label: 'CALCULATING' },
  { key: 'SUCCEEDED', label: 'SUCCEEDED' },
];

function resolveStageIndex(
  state: string | undefined,
  phase: string | undefined,
  progress: unknown,
): number {
  const normalizedState = String(state ?? '').trim().toUpperCase();
  const normalizedPhase = String(phase ?? '').trim().toUpperCase();
  if (normalizedState === 'SUCCEEDED') {
    return 3;
  }
  if (normalizedPhase === 'CALCULATING' || normalizedPhase === 'CALC') {
    return 2;
  }
  if (normalizedPhase === 'LOADING') {
    return 1;
  }
  if (normalizedState === 'RUNNING') {
    const pct = Number(progress ?? 0);
    return Number.isFinite(pct) && pct >= 66 ? 2 : 1;
  }
  return 0;
}

const taskColumns: FinanceTableColumn<StressTaskView>[] = [
  { key: 'taskId', title: '任务编号', width: 210, fixed: 'left', sortable: true },
  { key: 'engineType', title: '执行引擎', width: 150 },
  { key: 'status', title: '状态', width: 120 },
  {
    key: 'progress',
    title: '进度',
    width: 90,
    align: 'right',
    formatter: (value: unknown) => `${Number(value ?? 0)}%`,
  },
  { key: 'stage', title: '执行阶段（SSE 实时）', width: 340, sortable: false },
  { key: 'bizDate', title: '业务日期', width: 120 },
  {
    key: 'portIds',
    title: '组合范围',
    width: 220,
    formatter: (value: unknown) => (Array.isArray(value) ? value.join(', ') : String(value ?? '-')),
  },
  { key: 'createdBy', title: '提交人', width: 100 },
  { key: 'createdAt', title: '提交时间', width: 170 },
  { key: 'actions', title: '操作', width: 230, fixed: 'right', sortable: false },
];

function isActiveStatus(status: string | undefined): boolean {
  return status === 'QUEUED' || status === 'RUNNING' || status === 'CANCELLING';
}

const progressPercent = computed(() => {
  const raw = Number(progressState.value.progressPercent ?? 0);
  if (!Number.isFinite(raw)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(raw)));
});

const progressDisplayState = computed(
  () => progressState.value.state || lastReceiptState.value || 'QUEUED',
);

const canOpenResult = computed(
  () => progressTerminal.value && progressDisplayState.value === 'SUCCEEDED',
);

const canCancelActive = computed(
  () => Boolean(activeTaskId.value) && isActiveStatus(progressDisplayState.value),
);

const activeStageIndex = computed(() =>
  resolveStageIndex(
    progressDisplayState.value,
    progressState.value.phase,
    progressPercent.value,
  ),
);

function rowStageIndex(row: StressTaskView): number {
  if (row.taskId && row.taskId === activeTaskId.value) {
    return activeStageIndex.value;
  }
  return resolveStageIndex(row.status ?? row.state, row.phase, row.progress);
}

async function loadTasks(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    const result = await listStressTasks({
      status: statusFilter.value.trim() || undefined,
      engineType: engineFilter.value.trim() || undefined,
      page: page.value,
      pageSize: pageSize.value,
    });
    tasks.value = result.items;
    total.value = result.total;
  } catch (err) {
    tasks.value = [];
    total.value = 0;
    error.value = describeError(err).message;
  } finally {
    loading.value = false;
  }
}

async function loadOptions(): Promise<void> {
  try {
    const [scenarioList, templateList] = await Promise.all([
      listStressScenarios(),
      listStressTemplates(),
    ]);
    scenarios.value = scenarioList;
    templates.value = templateList;
  } catch (err) {
    error.value = describeError(err).message;
  }
}

function onSearch(): void {
  page.value = 1;
  void loadTasks();
}

function onReset(): void {
  statusFilter.value = '';
  engineFilter.value = '';
  page.value = 1;
  void loadTasks();
}

function goPage(next: number): void {
  const maxPage = Math.max(1, Math.ceil(total.value / pageSize.value));
  const target = Math.min(Math.max(1, next), maxPage);
  if (target === page.value) {
    return;
  }
  page.value = target;
  void loadTasks();
}

// ------------------------------------------------------------------ submit drawer

const drawerVisible = ref(false);
const submitting = ref(false);
const submitError = ref<string | null>(null);
const submitForm = reactive({
  templateId: '',
  scenarioId: '',
  portIdsText: 'DEMO_PTL_001',
  bizDate: '2026-12-30',
  engineType: 'local-deterministic',
});

function openDrawer(): void {
  submitError.value = null;
  if (!submitForm.templateId && templates.value[0]?.id !== undefined) {
    submitForm.templateId = String(templates.value[0].id);
  }
  if (!submitForm.scenarioId && scenarios.value[0]?.id !== undefined) {
    submitForm.scenarioId = String(scenarios.value[0].id);
  }
  drawerVisible.value = true;
}

function parsePortIds(text: string): string[] {
  return text
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

async function submitTask(): Promise<void> {
  submitError.value = null;
  const portIds = parsePortIds(submitForm.portIdsText);
  if (portIds.length === 0) {
    submitError.value = '组合范围不能为空';
    return;
  }
  const templateId = submitForm.templateId ? Number(submitForm.templateId) : undefined;
  const scenarioId = submitForm.scenarioId ? Number(submitForm.scenarioId) : undefined;
  submitting.value = true;
  try {
    const receipt = await submitStressTask({
      templateId: Number.isFinite(templateId) ? templateId : undefined,
      scenarioId: Number.isFinite(scenarioId) ? scenarioId : undefined,
      portIds,
      bizDate: submitForm.bizDate || undefined,
      engineType: submitForm.engineType || undefined,
    });
    activeTaskId.value = receipt.taskId;
    lastReceiptState.value = receipt.state ?? 'QUEUED';
    notice.value = `压测任务已提交：${receipt.taskId}`;
    drawerVisible.value = false;
    await loadTasks();
  } catch (err) {
    submitError.value = describeError(err).message;
  } finally {
    submitting.value = false;
  }
}

// ------------------------------------------------------------------ task actions

function trackTask(taskId: string): void {
  activeTaskId.value = taskId;
  lastReceiptState.value = 'QUEUED';
}

async function cancelActive(): Promise<void> {
  if (!activeTaskId.value) {
    return;
  }
  await cancelTask(activeTaskId.value);
}

async function cancelTask(taskId: string): Promise<void> {
  error.value = null;
  try {
    await cancelStressTask(taskId);
    notice.value = `已提交取消请求：${taskId}`;
    if (activeTaskId.value === taskId) {
      stopProgress();
    }
    await loadTasks();
  } catch (err) {
    error.value = describeError(err).message;
  }
}

function goResult(taskId: string): void {
  if (!taskId) {
    return;
  }
  void router.push({ path: '/stresstest/results', query: { testId: taskId } });
}

onMounted(() => {
  void loadOptions();
  void loadTasks();
});
</script>

<template>
  <section class="st-task-page" data-testid="stresstest-task-page">
    <header class="st-page__header">
      <div>
        <h2 class="st-page__title">压测任务</h2>
        <p class="st-page__subtitle">
          压测任务发起抽屉、任务历史列表与 SSE 实时进度（local-deterministic / fin-remote 双引擎）
        </p>
      </div>
      <div class="st-page__actions">
        <button
          type="button"
          class="portal-button portal-button--primary portal-button--small"
          data-testid="open-stress-task-drawer"
          @click="openDrawer"
        >
          发起压测任务
        </button>
      </div>
    </header>

    <QueryFilterBar
      title="任务筛选"
      :loading="loading"
      :active-count="[statusFilter, engineFilter].filter(Boolean).length"
      @search="onSearch"
      @reset="onReset"
    >
      <label class="st-filter-field">
        <span>任务状态</span>
        <select v-model="statusFilter" class="portal-input st-filter-input" data-testid="task-status-filter">
          <option value="">全部</option>
          <option value="QUEUED">QUEUED</option>
          <option value="RUNNING">RUNNING</option>
          <option value="SUCCEEDED">SUCCEEDED</option>
          <option value="FAILED">FAILED</option>
          <option value="CANCELLED">CANCELLED</option>
          <option value="TIMEOUT">TIMEOUT</option>
        </select>
      </label>
      <label class="st-filter-field">
        <span>执行引擎</span>
        <select v-model="engineFilter" class="portal-input st-filter-input" data-testid="task-engine-filter">
          <option value="">全部</option>
          <option value="local-deterministic">local-deterministic</option>
          <option value="fin-remote">fin-remote</option>
        </select>
      </label>
    </QueryFilterBar>

    <div v-if="notice" class="portal-alert portal-alert--success" data-testid="task-notice">
      {{ notice }}
    </div>
    <div v-if="error" class="portal-alert portal-alert--error" data-testid="task-error">
      {{ error }}
    </div>

    <div
      v-if="activeTaskId"
      class="st-progress-card"
      data-testid="stress-task-progress-panel"
    >
      <div class="st-progress-card__header">
        <strong>实时任务进度：{{ activeTaskId }}</strong>
        <div class="st-progress-card__actions">
          <button
            v-if="canCancelActive"
            type="button"
            class="portal-button portal-button--small portal-button--danger"
            data-testid="stress-task-cancel-active"
            @click="cancelActive"
          >
            取消任务
          </button>
          <button
            v-if="canOpenResult"
            type="button"
            class="portal-button portal-button--small portal-button--primary"
            data-testid="stress-open-result"
            @click="goResult(activeTaskId)"
          >
            查看压测结果
          </button>
        </div>
      </div>
      <div class="st-progress-card__body" data-testid="stress-task-progress">
        <span>状态：{{ progressDisplayState }}</span>
        <span>阶段：{{ progressState.phase || '-' }}</span>
        <span>进度：{{ progressPercent }}%</span>
        <span>事件数：{{ progressEvents.length }}</span>
      </div>
      <div class="st-progress-steps" data-testid="stress-task-stage-steps">
        <template v-for="(stage, index) in taskStages" :key="stage.key">
          <span
            class="st-progress-step"
            :class="{
              'st-progress-step--done': index < activeStageIndex,
              'st-progress-step--active': index === activeStageIndex,
            }"
            :data-stage="stage.key"
          >
            {{ stage.label }}
          </span>
          <span
            v-if="index < taskStages.length - 1"
            class="st-progress-step__arrow"
            aria-hidden="true"
          >
            →
          </span>
        </template>
      </div>
      <div class="st-progress-track">
        <div
          class="st-progress-track__bar"
          data-testid="stress-task-progress-bar"
          :style="{ width: `${progressPercent}%` }"
        />
      </div>
      <div v-if="progressState.message" class="st-progress-message" data-testid="stress-task-progress-message">
        {{ progressState.message }}
      </div>
    </div>

    <div data-testid="stress-task-table">
      <FinanceTable
        :columns="taskColumns"
        :data="tasks"
        row-key="taskId"
        table-id="stresstest-tasks"
        :loading="loading"
        :height="420"
        :preference-loader="taskPreference.preferenceLoader"
        :preference-saver="taskPreference.preferenceSaver"
      >
        <template #cell-status="{ row }">
          <StatusTag :value="row.status" :label="String(row.status ?? '-')" />
        </template>
        <template #cell-stage="{ row }">
          <div
            class="st-stage-steps"
            :data-testid="`task-stage-${row.taskId}`"
            :data-active-stage="rowStageIndex(row)"
          >
            <template v-for="(stage, index) in taskStages" :key="stage.key">
              <span
                class="st-stage-step"
                :class="{
                  'st-stage-step--done': index < rowStageIndex(row),
                  'st-stage-step--active': index === rowStageIndex(row),
                }"
              >
                {{ stage.label }}
              </span>
              <span
                v-if="index < taskStages.length - 1"
                class="st-stage-step__arrow"
                aria-hidden="true"
              >
                →
              </span>
            </template>
          </div>
        </template>
        <template #cell-actions="{ row }">
          <div class="st-row-actions">
            <button
              type="button"
              class="portal-button portal-button--small"
              :data-testid="`track-task-${row.taskId}`"
              @click.stop="trackTask(row.taskId)"
            >
              查看进度
            </button>
            <button
              v-if="isActiveStatus(row.status)"
              type="button"
              class="portal-button portal-button--small portal-button--danger"
              :data-testid="`task-cancel-${row.taskId}`"
              @click.stop="cancelTask(row.taskId)"
            >
              取消
            </button>
            <button
              v-if="row.status === 'SUCCEEDED'"
              type="button"
              class="portal-button portal-button--small portal-button--primary"
              :data-testid="`task-result-${row.taskId}`"
              @click.stop="goResult(row.taskId)"
            >
              查看结果
            </button>
          </div>
        </template>
      </FinanceTable>
    </div>

    <div class="st-pager" data-testid="task-pager">
      <span>共 {{ total }} 条，第 {{ page }} 页</span>
      <div class="st-pager__actions">
        <button
          type="button"
          class="portal-button portal-button--small"
          :disabled="page <= 1 || loading"
          data-testid="task-prev-page"
          @click="goPage(page - 1)"
        >
          上一页
        </button>
        <button
          type="button"
          class="portal-button portal-button--small"
          :disabled="page * pageSize >= total || loading"
          data-testid="task-next-page"
          @click="goPage(page + 1)"
        >
          下一页
        </button>
      </div>
    </div>

    <div
      v-if="drawerVisible"
      class="portal-drawer-overlay"
      data-testid="task-drawer-overlay"
      @click.self="drawerVisible = false"
    >
      <aside class="portal-drawer" data-testid="stress-task-drawer">
        <div class="portal-drawer__header">
          <h3>发起压测任务</h3>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-task-drawer"
            @click="drawerVisible = false"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div v-if="submitError" class="portal-alert portal-alert--error" data-testid="task-submit-error">
            {{ submitError }}
          </div>
          <div class="st-form-grid">
            <label class="st-filter-field">
              <span>压测模板</span>
              <select
                v-model="submitForm.templateId"
                class="portal-input"
                data-testid="task-template"
              >
                <option value="">请选择模板</option>
                <option v-for="item in templates" :key="item.id ?? item.templateCode" :value="String(item.id ?? '')">
                  {{ item.templateName }}（{{ item.templateCode }}）
                </option>
              </select>
            </label>
            <label class="st-filter-field">
              <span>压测情景</span>
              <select
                v-model="submitForm.scenarioId"
                class="portal-input"
                data-testid="task-scenario"
              >
                <option value="">请选择情景</option>
                <option v-for="item in scenarios" :key="item.id ?? item.scenarioCode" :value="String(item.id ?? '')">
                  {{ item.scenarioName }}（{{ item.scenarioCode }}）
                </option>
              </select>
            </label>
            <label class="st-filter-field">
              <span>组合范围（逗号分隔）</span>
              <input
                v-model="submitForm.portIdsText"
                class="portal-input"
                type="text"
                data-testid="task-port-ids"
              />
            </label>
            <label class="st-filter-field">
              <span>业务日期</span>
              <input
                v-model="submitForm.bizDate"
                class="portal-input"
                type="date"
                data-testid="task-biz-date"
              />
            </label>
            <label class="st-filter-field">
              <span>执行引擎</span>
              <select
                v-model="submitForm.engineType"
                class="portal-input"
                data-testid="task-engine-type"
              >
                <option value="local-deterministic">local-deterministic</option>
                <option value="fin-remote">fin-remote</option>
              </select>
            </label>
          </div>
          <div class="st-form-actions">
            <button
              type="button"
              class="portal-button portal-button--primary portal-button--small"
              :disabled="submitting"
              data-testid="submit-stress-task"
              @click="submitTask"
            >
              {{ submitting ? '提交中…' : '提交压测任务' }}
            </button>
          </div>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.st-task-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.st-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.st-page__title {
  margin: 0;
  font-size: 17px;
}

.st-page__subtitle {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.st-page__actions {
  display: flex;
  gap: 8px;
}

.st-filter-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.st-filter-input {
  width: 180px;
  min-width: 180px;
  max-width: 100%;
}

.st-row-actions {
  display: flex;
  gap: 6px;
}

.st-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.st-form-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.st-progress-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.st-progress-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}

.st-progress-card__actions {
  display: flex;
  gap: 6px;
}

.st-progress-card__body {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.st-progress-steps,
.st-stage-steps {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 3px;
  font-size: 10px;
  line-height: 1;
  overflow: hidden;
}

.st-progress-step,
.st-stage-step {
  padding: 3px 5px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface);
  color: var(--fin-text-disabled);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.st-progress-step--done,
.st-stage-step--done {
  border-color: color-mix(in srgb, var(--fin-success) 40%, transparent);
  background: color-mix(in srgb, var(--fin-success) 10%, transparent);
  color: var(--fin-success);
}

.st-progress-step--active,
.st-stage-step--active {
  border-color: var(--fin-primary);
  background: var(--fin-primary-soft);
  color: var(--fin-primary);
  font-weight: 600;
}

.st-progress-step__arrow,
.st-stage-step__arrow {
  color: var(--fin-text-disabled);
  font-size: 10px;
}

.st-progress-track {
  height: 8px;
  border-radius: 2px;
  background: var(--fin-surface-muted);
  overflow: hidden;
}

.st-progress-track__bar {
  height: 100%;
  background: var(--fin-primary);
  transition: width 0.2s ease;
}

.st-progress-message {
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.st-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.st-pager__actions {
  display: flex;
  gap: 6px;
}
</style>
