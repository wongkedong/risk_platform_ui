<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  DetailDrawer,
  FinanceTable,
  QueryFilterBar,
  StatusTag,
  useDict,
  useTablePreference,
  type FinanceTableColumn,
  type StatusTagType,
} from '@risk-platform/shared-ui';
import {
  batchConfirmFiveLevelClassifications,
  confirmFiveLevelClassification,
  createFiveLevelRiskLog,
  describeError,
  listFiveLevelClassifications,
  listFiveLevelHistory,
  listFiveLevelRiskLogs,
  submitFiveLevelExport,
  type FiveLevelHistoryView,
  type FiveLevelRiskLogView,
  type FiveLevelView,
} from '../../api/fivelevelApi';

const tablePreference = useTablePreference('fivelevel-classifications');
const historyPreference = useTablePreference('fivelevel-history');
const logPreference = useTablePreference('fivelevel-logs');
const { items: warnLevelOptions } = useDict('upms', 'WARN_LEVEL');

const secId = ref('');
const fundSource = ref('');
const acctType = ref('');
const assetManDept = ref('');
const periodReviewRes = ref('');
const typeStatus = ref('');
const batchDate = ref('');

const page = ref(1);
const pageSize = ref(20);
const total = ref(0);
const loading = ref(false);
const loadError = ref<string | null>(null);
const rows = ref<FiveLevelView[]>([]);
const selectedIds = ref<string[]>([]);

const exportNotice = ref<string | null>(null);
const exportError = ref<string | null>(null);
const exporting = ref(false);

// ------------------------------------------------------------------ single confirm
const singleVisible = ref(false);
const singleTarget = ref<FiveLevelView | null>(null);
const singleReviewRes = ref('3');
const singleBatchDate = ref('');
const singleSaving = ref(false);
const singleError = ref<string | null>(null);

// ------------------------------------------------------------------ batch confirm
const batchVisible = ref(false);
const batchConfirmDate = ref('');
const batchConfirmItems = ref<
  Array<{
    secId: string;
    fundSource?: string;
    acctType?: string;
    assetManDept?: string;
    periodReviewRes: string;
  }>
>([]);
const batchSaving = ref(false);
const batchError = ref<string | null>(null);

// ------------------------------------------------------------------ history drawer
const historyDrawerVisible = ref(false);

function openHistoryDrawer(): void {
  historyDrawerVisible.value = true;
  void loadHistory();
}

// ------------------------------------------------------------------ history
const historyLoading = ref(false);
const historyError = ref<string | null>(null);
const historyRows = ref<FiveLevelHistoryView[]>([]);

// ------------------------------------------------------------------ risk log drawer
const logDrawerVisible = ref(false);
const logLoading = ref(false);
const logSaving = ref(false);
const logError = ref<string | null>(null);
const logRows = ref<FiveLevelRiskLogView[]>([]);
const logForm = reactive({
  secId: '',
  commentMsg: '',
  warnLevel: 'HIGH',
  opinionMsg: '',
});

const selectedSet = computed(() => new Set(selectedIds.value));

const columns: FinanceTableColumn<FiveLevelView>[] = [
  { key: 'select', title: '选择', width: 70, sortable: false },
  { key: 'secId', title: '资产代码', width: 140, fixed: 'left', sortable: true },
  { key: 'secAbbr', title: '资产简称', width: 160, fixed: 'left' },
  { key: 'fundSource', title: '资金来源', width: 130 },
  { key: 'acctType', title: '账户类型', width: 120 },
  { key: 'assetManDept', title: '资产管理部门', width: 150 },
  { key: 'periodReviewRes', title: '复核结果', width: 110 },
  { key: 'periodScoreRes', title: '评分结果', width: 110 },
  { key: 'typeStatus', title: '确认状态', width: 110 },
  { key: 'batchDate', title: '批次', width: 120 },
  { key: 'actions', title: '操作', width: 190, fixed: 'right', sortable: false },
];

type ColumnGroupKey = 'core' | 'risk' | 'counterparty' | 'all';

const columnGroupOptions: Array<{ key: ColumnGroupKey; label: string }> = [
  { key: 'core', label: '核心概览' },
  { key: 'risk', label: '风险评级' },
  { key: 'counterparty', label: '交易对手与增信' },
  { key: 'all', label: '全部列' },
];

const columnGroupKeys: Record<Exclude<ColumnGroupKey, 'all'>, string[]> = {
  core: ['select', 'secId', 'secAbbr', 'typeStatus', 'batchDate', 'actions'],
  risk: ['select', 'secId', 'secAbbr', 'periodReviewRes', 'periodScoreRes', 'typeStatus', 'batchDate', 'actions'],
  counterparty: ['select', 'secId', 'secAbbr', 'fundSource', 'acctType', 'assetManDept', 'actions'],
};

const activeColumnGroup = ref<ColumnGroupKey>('all');
const columnVisibility = computed<Record<string, boolean>>(() => {
  if (activeColumnGroup.value === 'all') {
    return {};
  }
  const visible = new Set(columnGroupKeys[activeColumnGroup.value]);
  const state: Record<string, boolean> = {};
  for (const column of columns) {
    state[column.key] = visible.has(column.key);
  }
  return state;
});

function selectColumnGroup(group: ColumnGroupKey): void {
  activeColumnGroup.value = group;
}

function reviewStatusType(value: unknown): StatusTagType {
  const normalized = String(value ?? '').trim();
  if (['已确认', 'CONFIRMED', '1'].includes(normalized)) {
    return 'success';
  }
  if (['待确认', 'PENDING', '0'].includes(normalized)) {
    return 'warning';
  }
  return 'info';
}

async function onRowClick(row: FiveLevelView): Promise<void> {
  await openLogDrawer(row.secId);
}

const historyColumns: FinanceTableColumn<FiveLevelHistoryView>[] = [
  { key: 'batchDate', title: '批次日期', width: 120, fixed: 'left', sortable: true },
  { key: 'secId', title: '资产代码', width: 140 },
  { key: 'fundSource', title: '资金来源', width: 130 },
  { key: 'acctType', title: '账户类型', width: 120 },
  { key: 'assetManDept', title: '资产管理部门', width: 150 },
  { key: 'periodReviewRes', title: '复核结果', width: 110 },
  { key: 'classNeweast', title: '最新分类', width: 110 },
  { key: 'createUser', title: '操作人', width: 110 },
  { key: 'inputType', title: '录入方式', width: 110 },
];

const logColumns: FinanceTableColumn<FiveLevelRiskLogView>[] = [
  { key: 'commentTime', title: '点评时间', width: 180, fixed: 'left', sortable: true },
  { key: 'secId', title: '资产代码', width: 130 },
  { key: 'warnLevel', title: '预警等级', width: 100 },
  { key: 'commentMsg', title: '点评内容', width: 260 },
  { key: 'opinionMsg', title: '舆情信息', width: 220 },
];

async function loadClassifications(): Promise<void> {
  loading.value = true;
  loadError.value = null;
  try {
    const result = await listFiveLevelClassifications({
      secId: secId.value.trim() || undefined,
      fundSource: fundSource.value.trim() || undefined,
      acctType: acctType.value.trim() || undefined,
      assetManDept: assetManDept.value.trim() || undefined,
      periodReviewRes: periodReviewRes.value.trim() || undefined,
      typeStatus: typeStatus.value.trim() || undefined,
      batchDate: batchDate.value || undefined,
      page: page.value,
      pageSize: pageSize.value,
    });
    rows.value = result.items ?? [];
    total.value = result.total ?? 0;
  } catch (error) {
    rows.value = [];
    total.value = 0;
    loadError.value = describeError(error).message;
  } finally {
    loading.value = false;
  }
}

function onSearch(): void {
  page.value = 1;
  void loadClassifications();
}

function onReset(): void {
  secId.value = '';
  fundSource.value = '';
  acctType.value = '';
  assetManDept.value = '';
  periodReviewRes.value = '';
  typeStatus.value = '';
  batchDate.value = '';
  page.value = 1;
  void loadClassifications();
}

function goPage(next: number): void {
  const maxPage = Math.max(1, Math.ceil(total.value / pageSize.value));
  const target = Math.min(Math.max(1, next), maxPage);
  if (target === page.value) {
    return;
  }
  page.value = target;
  void loadClassifications();
}

function toggleSelect(row: FiveLevelView): void {
  const id = row.secId;
  if (!id) {
    return;
  }
  if (selectedSet.value.has(id)) {
    selectedIds.value = selectedIds.value.filter((item) => item !== id);
  } else {
    selectedIds.value = [...selectedIds.value, id];
  }
}

function openSingleConfirm(row: FiveLevelView): void {
  singleTarget.value = row;
  singleReviewRes.value = row.periodReviewRes ?? '3';
  singleBatchDate.value = row.batchDate ?? '';
  singleError.value = null;
  singleVisible.value = true;
}

async function submitSingleConfirm(): Promise<void> {
  const target = singleTarget.value;
  if (!target?.secId) {
    singleError.value = '资产代码不能为空';
    return;
  }
  if (!singleReviewRes.value.trim()) {
    singleError.value = '复核结果不能为空';
    return;
  }
  singleSaving.value = true;
  singleError.value = null;
  try {
    await confirmFiveLevelClassification(target.secId, {
      fundSource: target.fundSource ?? undefined,
      acctType: target.acctType ?? undefined,
      assetManDept: target.assetManDept ?? undefined,
      periodReviewRes: singleReviewRes.value.trim(),
      batchDate: singleBatchDate.value || undefined,
    });
    singleVisible.value = false;
    await loadClassifications();
  } catch (error) {
    singleError.value = describeError(error).message;
  } finally {
    singleSaving.value = false;
  }
}

function openBatchConfirm(): void {
  if (selectedIds.value.length === 0) {
    selectedIds.value = rows.value.map((row) => row.secId).filter(Boolean);
  }
  const set = new Set(selectedIds.value);
  batchConfirmItems.value = rows.value
    .filter((row) => set.has(row.secId))
    .map((row) => ({
      secId: row.secId,
      fundSource: row.fundSource ?? undefined,
      acctType: row.acctType ?? undefined,
      assetManDept: row.assetManDept ?? undefined,
      periodReviewRes: row.periodReviewRes ?? '3',
    }));
  batchConfirmDate.value = batchDate.value || '';
  batchError.value = null;
  batchVisible.value = true;
}

async function submitBatchConfirm(): Promise<void> {
  if (batchConfirmItems.value.length === 0) {
    batchError.value = '请选择要批量确认的资产';
    return;
  }
  batchSaving.value = true;
  batchError.value = null;
  try {
    await batchConfirmFiveLevelClassifications({
      batchDate: batchConfirmDate.value || undefined,
      items: batchConfirmItems.value.map((item) => ({
        secId: item.secId,
        fundSource: item.fundSource,
        acctType: item.acctType,
        assetManDept: item.assetManDept,
        periodReviewRes: item.periodReviewRes,
      })),
    });
    batchVisible.value = false;
    selectedIds.value = [];
    await loadClassifications();
    await loadHistory();
  } catch (error) {
    batchError.value = describeError(error).message;
  } finally {
    batchSaving.value = false;
  }
}

async function loadHistory(): Promise<void> {
  historyLoading.value = true;
  historyError.value = null;
  try {
    historyRows.value = await listFiveLevelHistory({
      secId: secId.value.trim() || undefined,
      fundSource: fundSource.value.trim() || undefined,
      acctType: acctType.value.trim() || undefined,
      assetManDept: assetManDept.value.trim() || undefined,
      batchDate: batchDate.value || undefined,
    });
  } catch (error) {
    historyRows.value = [];
    historyError.value = describeError(error).message;
  } finally {
    historyLoading.value = false;
  }
}

async function openLogDrawer(forSecId?: string): Promise<void> {
  logDrawerVisible.value = true;
  logError.value = null;
  if (forSecId) {
    logForm.secId = forSecId;
  }
  await loadLogs();
}

async function loadLogs(): Promise<void> {
  logLoading.value = true;
  logError.value = null;
  try {
    logRows.value = await listFiveLevelRiskLogs({
      secId: logForm.secId.trim() || undefined,
    });
  } catch (error) {
    logRows.value = [];
    logError.value = describeError(error).message;
  } finally {
    logLoading.value = false;
  }
}

async function submitLog(): Promise<void> {
  if (!logForm.secId.trim()) {
    logError.value = '资产代码不能为空';
    return;
  }
  if (!logForm.commentMsg.trim()) {
    logError.value = '点评内容不能为空';
    return;
  }
  logSaving.value = true;
  logError.value = null;
  try {
    await createFiveLevelRiskLog({
      secId: logForm.secId.trim(),
      commentMsg: logForm.commentMsg.trim(),
      warnLevel: logForm.warnLevel.trim() || undefined,
      opinionMsg: logForm.opinionMsg.trim() || undefined,
    });
    logForm.commentMsg = '';
    logForm.opinionMsg = '';
    await loadLogs();
  } catch (error) {
    logError.value = describeError(error).message;
  } finally {
    logSaving.value = false;
  }
}

async function submitExport(): Promise<void> {
  exportNotice.value = null;
  exportError.value = null;
  exporting.value = true;
  try {
    const receipt = await submitFiveLevelExport({
      secId: secId.value.trim() || undefined,
      fundSource: fundSource.value.trim() || undefined,
      acctType: acctType.value.trim() || undefined,
      assetManDept: assetManDept.value.trim() || undefined,
      periodReviewRes: periodReviewRes.value.trim() || undefined,
      typeStatus: typeStatus.value.trim() || undefined,
      batchDate: batchDate.value || undefined,
    });
    const taskId = receipt.taskId ? String(receipt.taskId) : '';
    exportNotice.value = taskId
      ? `五级分类导出任务已提交（${taskId}），请前往下载中心查看。`
      : '五级分类导出任务已提交，请前往下载中心查看。';
  } catch (error) {
    exportError.value = describeError(error).message;
  } finally {
    exporting.value = false;
  }
}

onMounted(() => {
  void loadClassifications();
  void loadHistory();
});
</script>

<template>
  <section class="fl-page" data-testid="fivelevel-workbench-page">
    <header class="fl-page__header">
      <div>
        <h2 class="fl-page__title">五级分类工作台</h2>
        <p class="fl-page__subtitle">多维筛选、单条/批量确认、历史批次快照与风险日志</p>
      </div>
      <div class="fl-page__actions">
        <button
          type="button"
          class="portal-button portal-button--small"
          data-testid="open-batch-confirm-dialog"
          @click="openBatchConfirm"
        >
          批量确认
        </button>
        <button
          type="button"
          class="portal-button portal-button--small"
          :disabled="exporting"
          data-testid="fivelevel-export-button"
          @click="submitExport"
        >
          {{ exporting ? '提交中…' : '异步导出' }}
        </button>
        <button
          type="button"
          class="portal-button portal-button--small"
          data-testid="open-fivelevel-log-drawer"
          @click="openLogDrawer()"
        >
          风险日志
        </button>
        <button
          type="button"
          class="portal-button portal-button--small"
          data-testid="open-fivelevel-history-drawer"
          @click="openHistoryDrawer"
        >
          历史快照
        </button>
      </div>
    </header>

    <div
      v-if="exportNotice"
      class="portal-alert portal-alert--success"
      data-testid="fivelevel-export-notice"
    >
      {{ exportNotice }}
    </div>
    <div
      v-if="exportError"
      class="portal-alert portal-alert--error"
      data-testid="fivelevel-export-error"
    >
      {{ exportError }}
    </div>

    <QueryFilterBar
      title="五级分类筛选"
      :loading="loading"
      :active-count="
        [secId, fundSource, acctType, assetManDept, periodReviewRes, typeStatus, batchDate].filter(
          Boolean,
        ).length
      "
      @search="onSearch"
      @reset="onReset"
    >
      <label class="fl-filter-field">
        <span>资产代码</span>
        <input
          v-model="secId"
          class="portal-input fl-filter-input"
          type="text"
          data-testid="fivelevel-secId"
          @keyup.enter="onSearch"
        />
      </label>
      <label class="fl-filter-field">
        <span>资金来源</span>
        <input
          v-model="fundSource"
          class="portal-input fl-filter-input"
          type="text"
          data-testid="fivelevel-fundSource"
        />
      </label>
      <label class="fl-filter-field">
        <span>账户类型</span>
        <input
          v-model="acctType"
          class="portal-input fl-filter-input"
          type="text"
          data-testid="fivelevel-acctType"
        />
      </label>
      <label class="fl-filter-field">
        <span>管理部门</span>
        <input
          v-model="assetManDept"
          class="portal-input fl-filter-input"
          type="text"
          data-testid="fivelevel-assetManDept"
        />
      </label>
      <label class="fl-filter-field">
        <span>复核结果</span>
        <input
          v-model="periodReviewRes"
          class="portal-input fl-filter-input"
          type="text"
          data-testid="fivelevel-periodReviewRes"
        />
      </label>
      <label class="fl-filter-field">
        <span>确认状态</span>
        <input
          v-model="typeStatus"
          class="portal-input fl-filter-input"
          type="text"
          data-testid="fivelevel-typeStatus"
        />
      </label>
      <label class="fl-filter-field">
        <span>批次日期</span>
        <input
          v-model="batchDate"
          class="portal-input fl-filter-input"
          type="date"
          data-testid="fivelevel-batchDate"
        />
      </label>
    </QueryFilterBar>

    <div v-if="loadError" class="portal-alert portal-alert--error" data-testid="fivelevel-load-error">
      {{ loadError }}
    </div>

    <div class="fl-column-groups" data-testid="fivelevel-column-groups">
      <span class="fl-column-groups__label">字段分组</span>
      <button
        v-for="option in columnGroupOptions"
        :key="option.key"
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeColumnGroup === option.key }"
        :data-testid="`column-group-${option.key}`"
        @click="selectColumnGroup(option.key)"
      >
        {{ option.label }}
      </button>
    </div>

    <FinanceTable
      :columns="columns"
      :data="rows"
      row-key="secId"
      table-id="fivelevel-classifications"
      :loading="loading"
      :height="420"
      :column-visibility="columnVisibility"
      :preference-loader="tablePreference.preferenceLoader"
      :preference-saver="tablePreference.preferenceSaver"
      @row-click="onRowClick"
    >
      <template #cell-select="{ row }">
        <input
          type="checkbox"
          :checked="selectedSet.has(row.secId)"
          :data-testid="`select-fivelevel-${row.secId}`"
          @click.stop
          @change="toggleSelect(row)"
        />
      </template>
      <template #cell-typeStatus="{ row }">
        <StatusTag
          :value="row.typeStatus"
          :label="String(row.typeStatus ?? '-')"
          :type="reviewStatusType(row.typeStatus)"
        />
      </template>
      <template #cell-actions="{ row }">
        <div class="fl-row-actions">
          <button
            type="button"
            class="portal-button portal-button--small portal-button--primary"
            :data-testid="`confirm-fivelevel-${row.secId}`"
            @click.stop="openSingleConfirm(row)"
          >
            确认
          </button>
          <button
            type="button"
            class="portal-button portal-button--small"
            :data-testid="`log-fivelevel-${row.secId}`"
            @click.stop="openLogDrawer(row.secId)"
          >
            日志
          </button>
        </div>
      </template>
    </FinanceTable>

    <div class="fl-pager" data-testid="fivelevel-pager">
      <span>共 {{ total }} 条，第 {{ page }} 页</span>
      <div class="fl-pager__actions">
        <button
          type="button"
          class="portal-button portal-button--small"
          :disabled="page <= 1 || loading"
          data-testid="fivelevel-prev-page"
          @click="goPage(page - 1)"
        >
          上一页
        </button>
        <button
          type="button"
          class="portal-button portal-button--small"
          :disabled="page * pageSize >= total || loading"
          data-testid="fivelevel-next-page"
          @click="goPage(page + 1)"
        >
          下一页
        </button>
      </div>
    </div>

    <div v-if="historyDrawerVisible" data-testid="fivelevel-history-drawer">
      <DetailDrawer
        :model-value="historyDrawerVisible"
        title="历史批次快照"
        entity-id="history-snapshot"
        :subtitle="`共 ${historyRows.length} 条快照`"
        :width="860"
        @update:model-value="historyDrawerVisible = $event"
      >
        <template #header-extra>
          <button
            type="button"
            class="portal-button portal-button--small"
            data-testid="load-fivelevel-history"
            @click="loadHistory"
          >
            刷新历史快照
          </button>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-fivelevel-history-drawer"
            @click="historyDrawerVisible = false"
          >
            关闭
          </button>
        </template>
        <div
          v-if="historyError"
          class="portal-alert portal-alert--error"
          data-testid="fivelevel-history-drawer-error"
        >
          {{ historyError }}
        </div>
        <div data-testid="fivelevel-history-drawer-table">
          <FinanceTable
            :columns="historyColumns"
            :data="historyRows"
            row-key="secId"
            table-id="fivelevel-history-drawer"
            :loading="historyLoading"
            :height="360"
            :preference-loader="historyPreference.preferenceLoader"
            :preference-saver="historyPreference.preferenceSaver"
          />
        </div>
      </DetailDrawer>
    </div>

    <!-- single confirm modal -->
    <div
      v-if="singleVisible"
      class="portal-overlay"
      data-testid="fivelevel-confirm-modal"
      @click.self="singleVisible = false"
    >
      <div class="portal-modal">
        <div class="portal-modal__header">
          <h3>单条确认：{{ singleTarget?.secId }}</h3>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            @click="singleVisible = false"
          >
            ×
          </button>
        </div>
        <div class="portal-field">
          <label>复核结果</label>
          <input
            v-model="singleReviewRes"
            class="portal-input"
            data-testid="single-confirm-res"
          />
        </div>
        <div class="portal-field">
          <label>批次日期</label>
          <input
            v-model="singleBatchDate"
            class="portal-input"
            type="date"
            data-testid="single-confirm-date"
          />
        </div>
        <div v-if="singleError" class="portal-alert portal-alert--error" data-testid="single-confirm-error">
          {{ singleError }}
        </div>
        <div class="portal-modal__footer">
          <button type="button" class="portal-button" @click="singleVisible = false">取消</button>
          <button
            type="button"
            class="portal-button portal-button--primary"
            :disabled="singleSaving"
            data-testid="submit-single-confirm"
            @click="submitSingleConfirm"
          >
            {{ singleSaving ? '提交中…' : '确认' }}
          </button>
        </div>
      </div>
    </div>

    <!-- batch confirm modal -->
    <div
      v-if="batchVisible"
      class="portal-overlay"
      data-testid="fivelevel-batch-confirm-modal"
      @click.self="batchVisible = false"
    >
      <div class="portal-modal fl-modal--wide">
        <div class="portal-modal__header">
          <h3>批量确认（{{ batchConfirmItems.length }} 条）</h3>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            @click="batchVisible = false"
          >
            ×
          </button>
        </div>
        <div class="portal-field">
          <label>批次日期</label>
          <input
            v-model="batchConfirmDate"
            class="portal-input"
            type="date"
            data-testid="batch-confirm-date"
          />
        </div>
        <div class="fl-batch-list" data-testid="batch-confirm-items">
          <div v-for="item in batchConfirmItems" :key="item.secId" class="fl-batch-item">
            <span>{{ item.secId }}</span>
            <input
              v-model="item.periodReviewRes"
              class="portal-input fl-batch-res"
              :data-testid="`batch-confirm-res-${item.secId}`"
            />
          </div>
        </div>
        <div v-if="batchError" class="portal-alert portal-alert--error" data-testid="batch-confirm-error">
          {{ batchError }}
        </div>
        <div class="portal-modal__footer">
          <button type="button" class="portal-button" @click="batchVisible = false">取消</button>
          <button
            type="button"
            class="portal-button portal-button--primary"
            :disabled="batchSaving"
            data-testid="submit-batch-confirm"
            @click="submitBatchConfirm"
          >
            {{ batchSaving ? '提交中…' : '提交批量确认' }}
          </button>
        </div>
      </div>
    </div>

    <!-- risk log drawer -->
    <div v-if="logDrawerVisible" data-testid="fivelevel-log-drawer">
      <DetailDrawer
        :model-value="logDrawerVisible"
        title="五级分类风险日志"
        :entity-id="logForm.secId || 'ALL'"
        subtitle="批注与风险点评"
        :width="880"
        @update:model-value="logDrawerVisible = $event"
      >
        <template #header-extra>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-fivelevel-log-drawer"
            @click="logDrawerVisible = false"
          >
            关闭
          </button>
        </template>
        <div class="fl-log-form">
          <div class="portal-field">
            <label>资产代码</label>
            <input
              v-model="logForm.secId"
              class="portal-input"
              data-testid="fivelevel-log-secId"
            />
          </div>
          <div class="portal-field">
            <label>预警等级</label>
            <select
              v-model="logForm.warnLevel"
              class="portal-input"
              data-testid="fivelevel-log-warnLevel"
            >
              <option v-for="item in warnLevelOptions" :key="item.code" :value="item.code">
                {{ item.label }}
              </option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>
          </div>
          <div class="portal-field">
            <label>点评内容</label>
            <input
              v-model="logForm.commentMsg"
              class="portal-input"
              data-testid="fivelevel-log-comment"
            />
          </div>
          <div class="portal-field">
            <label>舆情信息</label>
            <input
              v-model="logForm.opinionMsg"
              class="portal-input"
              data-testid="fivelevel-log-opinion"
            />
          </div>
          <button
            type="button"
            class="portal-button portal-button--primary"
            :disabled="logSaving"
            data-testid="submit-fivelevel-log"
            @click="submitLog"
          >
            {{ logSaving ? '提交中…' : '新增风险日志' }}
          </button>
        </div>
        <div v-if="logError" class="portal-alert portal-alert--error" data-testid="fivelevel-log-error">
          {{ logError }}
        </div>
        <div data-testid="fivelevel-log-table">
          <FinanceTable
            :columns="logColumns"
            :data="logRows"
            row-key="commentTime"
            table-id="fivelevel-logs"
            :loading="logLoading"
            :height="320"
            :preference-loader="logPreference.preferenceLoader"
            :preference-saver="logPreference.preferenceSaver"
          />
        </div>
      </DetailDrawer>
    </div>
  </section>
</template>

<style scoped>
.fl-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.fl-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.fl-page__title {
  margin: 0;
  font-size: 17px;
}

.fl-page__subtitle {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.fl-page__actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.fl-filter-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.fl-filter-input {
  width: 180px;
  min-width: 180px;
  max-width: 100%;
}

.fl-row-actions {
  display: flex;
  gap: 6px;
}

.fl-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.fl-pager__actions {
  display: flex;
  gap: 6px;
}

.fl-column-groups {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 6px 10px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface-muted);
}

.fl-column-groups__label {
  margin-right: 4px;
  color: var(--fin-text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.fl-history {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.fl-history__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.fl-section-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}

.fl-modal--wide {
  width: 720px;
  max-width: 94vw;
}

.fl-batch-list {
  max-height: 260px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 10px;
}

.fl-batch-item {
  display: grid;
  grid-template-columns: 160px minmax(0, 1fr);
  gap: 8px;
  align-items: center;
  font-size: 12px;
}

.fl-batch-res {
  min-width: 120px;
}

.fl-log-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  align-items: end;
  margin-bottom: 10px;
}

.fl-log-form .portal-field {
  margin-bottom: 0;
}

.portal-drawer--wide {
  width: 820px;
  max-width: 96vw;
}
</style>
