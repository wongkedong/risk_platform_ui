<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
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
  addRectificationDetail,
  describeError,
  getRectification,
  listMonitorLogs,
  listRectifications,
  type MonitorLogRow,
  type RectifyDetailView,
  type RectifyView,
} from '../../api/monitoringApi';

const rectifyPreference = useTablePreference('monitoring-rectifications');
const logPreference = useTablePreference('monitoring-logs');
const { items: logLevelOptions } = useDict('upms', 'LOG_LEVEL');

type TabKey = 'rectify' | 'logs';
const activeTab = ref<TabKey>('rectify');

// ------------------------------------------------------------------ rectification main list
const rectifyKeyword = ref('');
const rectifyPage = ref(1);
const rectifyPageSize = ref(20);
const rectifyTotal = ref(0);
const rectifications = ref<RectifyView[]>([]);
const rectifyLoading = ref(false);
const rectifyError = ref<string | null>(null);

const detailVisible = ref(false);
const detailLoading = ref(false);
const detailError = ref<string | null>(null);
const selectedRectify = ref<RectifyView | null>(null);
const rectifyDetails = ref<RectifyDetailView[]>([]);
const detailSaving = ref(false);
const detailForm = reactive({
  sn: '1',
  issueType: 'INDICATOR',
  issueText: '',
  rectifyPlan: '',
  rectifyStartDate: '',
  rectifyEndDate: '',
});

// ------------------------------------------------------------------ monitor logs
const logsLoaded = ref(false);
const logDate = ref('');
const logStartDate = ref('');
const logEndDate = ref('');
const logLvl = ref('');
const logPortfolioId = ref('');
const logIndId = ref('');
const logKeyword = ref('');
const logPage = ref(1);
const logPageSize = ref(20);
const logTotal = ref(0);
const logs = ref<MonitorLogRow[]>([]);
const logLoading = ref(false);
const logError = ref<string | null>(null);

const rectifyColumns: FinanceTableColumn<RectifyView>[] = [
  { key: 'seqNo', title: '整改单号', width: 150, fixed: 'left', sortable: true },
  { key: 'rectifyId', title: '整改编号', width: 150 },
  { key: 'rectifyName', title: '整改名称', width: 220 },
  { key: 'createUser', title: '创建人', width: 110 },
  { key: 'createTime', title: '创建时间', width: 180 },
  { key: 'inputType', title: '录入方式', width: 100 },
  { key: 'actions', title: '操作', width: 110, fixed: 'right', sortable: false },
];

const detailColumns: FinanceTableColumn<RectifyDetailView>[] = [
  { key: 'sn', title: '序号', width: 70, sortable: false },
  { key: 'issueType', title: '问题类型', width: 120, sortable: false },
  { key: 'issueSource', title: '问题来源', width: 120, sortable: false },
  { key: 'issueText', title: '问题描述', width: 220, sortable: false },
  { key: 'rectifyPlan', title: '整改计划', width: 220, sortable: false },
  { key: 'rectifyStartDate', title: '开始日期', width: 120, sortable: false },
  { key: 'rectifyEndDate', title: '结束日期', width: 120, sortable: false },
  { key: 'isRectify', title: '是否整改', width: 100, sortable: false },
];

const logColumns: FinanceTableColumn<MonitorLogRow>[] = [
  { key: 'logTime', title: '日志时间', width: 180, fixed: 'left', sortable: true },
  { key: 'logLvl', title: '级别', width: 90 },
  { key: 'functionId', title: '功能编号', width: 140 },
  { key: 'portfolioId', title: '组合代码', width: 140 },
  { key: 'indId', title: '指标编号', width: 140 },
  { key: 'message', title: '日志内容', width: 280 },
  { key: 'createUser', title: '操作人', width: 110 },
];

function logLevelTagType(value: unknown): StatusTagType {
  switch (String(value ?? '').trim().toUpperCase()) {
    case 'INFO':
      return 'success';
    case 'WARN':
    case 'WARNING':
      return 'warning';
    case 'ERROR':
      return 'danger';
    default:
      return 'info';
  }
}

function rectifyStatusLabel(seqNo: string | undefined): string {
  const row = rectifications.value.find((item) => item.seqNo === seqNo);
  if (!row) {
    return '处理中';
  }
  const details = selectedRectify.value?.details ?? [];
  return row.seqNo && details.length > 0 ? `已登记 ${details.length} 项` : '待登记明细';
}

function rectifyStatusType(seqNo: string | undefined): StatusTagType {
  const row = rectifications.value.find((item) => item.seqNo === seqNo);
  if (!row) {
    return 'info';
  }
  return selectedRectify.value?.details?.length ? 'primary' : 'warning';
}

async function loadRectifications(): Promise<void> {
  rectifyLoading.value = true;
  rectifyError.value = null;
  try {
    const result = await listRectifications({
      keyword: rectifyKeyword.value.trim() || undefined,
      page: rectifyPage.value,
      pageSize: rectifyPageSize.value,
    });
    rectifications.value = result.items ?? [];
    rectifyTotal.value = result.total ?? 0;
  } catch (error) {
    rectifications.value = [];
    rectifyTotal.value = 0;
    rectifyError.value = describeError(error).message;
  } finally {
    rectifyLoading.value = false;
  }
}

function onRectifySearch(): void {
  rectifyPage.value = 1;
  void loadRectifications();
}

function onRectifyReset(): void {
  rectifyKeyword.value = '';
  rectifyPage.value = 1;
  void loadRectifications();
}

function goRectifyPage(next: number): void {
  const maxPage = Math.max(1, Math.ceil(rectifyTotal.value / rectifyPageSize.value));
  const target = Math.min(Math.max(1, next), maxPage);
  if (target === rectifyPage.value) {
    return;
  }
  rectifyPage.value = target;
  void loadRectifications();
}

async function openRectifyDetail(row: RectifyView): Promise<void> {
  if (!row.seqNo) {
    return;
  }
  detailVisible.value = true;
  detailLoading.value = true;
  detailError.value = null;
  selectedRectify.value = row;
  rectifyDetails.value = [];
  try {
    const detail = await getRectification(row.seqNo);
    selectedRectify.value = detail;
    rectifyDetails.value = Array.isArray(detail.details) ? detail.details : [];
  } catch (error) {
    detailError.value = describeError(error).message;
  } finally {
    detailLoading.value = false;
  }
}

async function submitDetail(): Promise<void> {
  const current = selectedRectify.value;
  const seqNo = current?.seqNo;
  if (!current || !seqNo) {
    detailError.value = '整改单号不能为空';
    return;
  }
  if (!detailForm.issueText.trim()) {
    detailError.value = '问题描述不能为空';
    return;
  }
  detailSaving.value = true;
  detailError.value = null;
  try {
    await addRectificationDetail(seqNo, {
      sn: Number(detailForm.sn) || 1,
      rectifyId: current.rectifyId,
      issueType: detailForm.issueType,
      issueText: detailForm.issueText.trim(),
      rectifyPlan: detailForm.rectifyPlan.trim(),
      rectifyStartDate: detailForm.rectifyStartDate || undefined,
      rectifyEndDate: detailForm.rectifyEndDate || undefined,
    });
    detailForm.issueText = '';
    detailForm.rectifyPlan = '';
    await openRectifyDetail(current);
  } catch (error) {
    detailError.value = describeError(error).message;
  } finally {
    detailSaving.value = false;
  }
}

async function loadLogs(): Promise<void> {
  logLoading.value = true;
  logError.value = null;
  try {
    const result = await listMonitorLogs({
      logDate: logDate.value || undefined,
      startDate: logStartDate.value || undefined,
      endDate: logEndDate.value || undefined,
      logLvl: logLvl.value.trim() || undefined,
      portfolioId: logPortfolioId.value.trim() || undefined,
      indId: logIndId.value.trim() || undefined,
      keyword: logKeyword.value.trim() || undefined,
      page: logPage.value,
      pageSize: logPageSize.value,
    });
    logs.value = result.items ?? [];
    logTotal.value = result.total ?? 0;
    logsLoaded.value = true;
  } catch (error) {
    logs.value = [];
    logTotal.value = 0;
    logError.value = describeError(error).message;
  } finally {
    logLoading.value = false;
  }
}

function onLogSearch(): void {
  logPage.value = 1;
  void loadLogs();
}

function onLogReset(): void {
  logDate.value = '';
  logStartDate.value = '';
  logEndDate.value = '';
  logLvl.value = '';
  logPortfolioId.value = '';
  logIndId.value = '';
  logKeyword.value = '';
  logPage.value = 1;
  void loadLogs();
}

function goLogPage(next: number): void {
  const maxPage = Math.max(1, Math.ceil(logTotal.value / logPageSize.value));
  const target = Math.min(Math.max(1, next), maxPage);
  if (target === logPage.value) {
    return;
  }
  logPage.value = target;
  void loadLogs();
}

function switchTab(tab: TabKey): void {
  activeTab.value = tab;
  if (tab === 'logs' && !logsLoaded.value && !logLoading.value) {
    void loadLogs();
  }
}

onMounted(() => {
  void loadRectifications();
});
</script>

<template>
  <section class="mon-page" data-testid="rectify-log-page">
    <header class="mon-page__header">
      <div>
        <h2 class="mon-page__title">整改跟踪与监控日志</h2>
        <p class="mon-page__subtitle">整改主单/明细跟踪，以及 li_isup_log 监控日志查询</p>
      </div>
    </header>

    <nav class="mon-tabs" data-testid="rectify-log-tabs">
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'rectify' }"
        data-testid="tab-rectifications"
        @click="switchTab('rectify')"
      >
        整改跟踪
      </button>
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'logs' }"
        data-testid="tab-monitor-logs"
        @click="switchTab('logs')"
      >
        监控日志
      </button>
    </nav>

    <template v-if="activeTab === 'rectify'">
      <QueryFilterBar
        title="整改筛选"
        :loading="rectifyLoading"
        :active-count="rectifyKeyword ? 1 : 0"
        @search="onRectifySearch"
        @reset="onRectifyReset"
      >
        <label class="mon-filter-field">
          <span>关键字</span>
          <input
            v-model="rectifyKeyword"
            class="portal-input mon-filter-input"
            type="text"
            placeholder="整改单号 / 编号 / 名称"
            data-testid="rectify-keyword"
            @keyup.enter="onRectifySearch"
          />
        </label>
      </QueryFilterBar>

      <div
        v-if="rectifyError"
        class="portal-alert portal-alert--error"
        data-testid="rectify-load-error"
      >
        {{ rectifyError }}
      </div>

      <FinanceTable
        :columns="rectifyColumns"
        :data="rectifications"
        row-key="seqNo"
        table-id="monitoring-rectifications"
        :loading="rectifyLoading"
        :height="400"
        :preference-loader="rectifyPreference.preferenceLoader"
        :preference-saver="rectifyPreference.preferenceSaver"
      >
        <template #cell-inputType="{ row }">
          <StatusTag
            :value="row.inputType"
            :label="row.inputType === 'MANUAL' ? '手工录入' : String(row.inputType ?? '-')"
            :type="row.inputType === 'MANUAL' ? 'info' : 'primary'"
          />
        </template>
        <template #cell-actions="{ row }">
          <button
            type="button"
            class="portal-button portal-button--small"
            :data-testid="`view-rectify-${row.seqNo}`"
            @click.stop="openRectifyDetail(row)"
          >
            查看明细
          </button>
        </template>
      </FinanceTable>

      <div class="mon-pager" data-testid="rectify-pager">
        <span>共 {{ rectifyTotal }} 条，第 {{ rectifyPage }} 页</span>
        <div class="mon-pager__actions">
          <button
            type="button"
            class="portal-button portal-button--small"
            :disabled="rectifyPage <= 1 || rectifyLoading"
            data-testid="rectify-prev-page"
            @click="goRectifyPage(rectifyPage - 1)"
          >
            上一页
          </button>
          <button
            type="button"
            class="portal-button portal-button--small"
            :disabled="rectifyPage * rectifyPageSize >= rectifyTotal || rectifyLoading"
            data-testid="rectify-next-page"
            @click="goRectifyPage(rectifyPage + 1)"
          >
            下一页
          </button>
        </div>
      </div>
    </template>

    <template v-else>
      <QueryFilterBar
        title="监控日志筛选"
        :loading="logLoading"
        :active-count="
          [logDate, logStartDate, logEndDate, logLvl, logPortfolioId, logIndId, logKeyword].filter(
            Boolean,
          ).length
        "
        @search="onLogSearch"
        @reset="onLogReset"
      >
        <label class="mon-filter-field">
          <span>日志日期</span>
          <input
            v-model="logDate"
            class="portal-input mon-filter-input"
            type="date"
            data-testid="log-date"
          />
        </label>
        <label class="mon-filter-field">
          <span>开始日期</span>
          <input
            v-model="logStartDate"
            class="portal-input mon-filter-input"
            type="date"
            data-testid="log-start-date"
          />
        </label>
        <label class="mon-filter-field">
          <span>结束日期</span>
          <input
            v-model="logEndDate"
            class="portal-input mon-filter-input"
            type="date"
            data-testid="log-end-date"
          />
        </label>
        <label class="mon-filter-field">
          <span>日志级别</span>
          <select v-model="logLvl" class="portal-input mon-filter-input" data-testid="log-level">
            <option value="">全部</option>
            <option v-for="item in logLevelOptions" :key="item.code" :value="item.code">
              {{ item.label }}
            </option>
            <option value="INFO">INFO</option>
            <option value="WARN">WARN</option>
            <option value="ERROR">ERROR</option>
          </select>
        </label>
        <label class="mon-filter-field">
          <span>组合代码</span>
          <input
            v-model="logPortfolioId"
            class="portal-input mon-filter-input"
            type="text"
            data-testid="log-portfolio-id"
          />
        </label>
        <label class="mon-filter-field">
          <span>指标编号</span>
          <input
            v-model="logIndId"
            class="portal-input mon-filter-input"
            type="text"
            data-testid="log-ind-id"
          />
        </label>
        <label class="mon-filter-field">
          <span>关键字</span>
          <input
            v-model="logKeyword"
            class="portal-input mon-filter-input"
            type="text"
            data-testid="log-keyword"
            @keyup.enter="onLogSearch"
          />
        </label>
      </QueryFilterBar>

      <div v-if="logError" class="portal-alert portal-alert--error" data-testid="log-load-error">
        {{ logError }}
      </div>

      <FinanceTable
        :columns="logColumns"
        :data="logs"
        row-key="logId"
        table-id="monitoring-logs"
        :loading="logLoading"
        :height="420"
        :preference-loader="logPreference.preferenceLoader"
        :preference-saver="logPreference.preferenceSaver"
      >
        <template #cell-logLvl="{ row }">
          <StatusTag
            :value="row.logLvl"
            :label="String(row.logLvl ?? '-')"
            :type="logLevelTagType(row.logLvl)"
          />
        </template>
      </FinanceTable>

      <div class="mon-pager" data-testid="log-pager">
        <span>共 {{ logTotal }} 条，第 {{ logPage }} 页</span>
        <div class="mon-pager__actions">
          <button
            type="button"
            class="portal-button portal-button--small"
            :disabled="logPage <= 1 || logLoading"
            data-testid="log-prev-page"
            @click="goLogPage(logPage - 1)"
          >
            上一页
          </button>
          <button
            type="button"
            class="portal-button portal-button--small"
            :disabled="logPage * logPageSize >= logTotal || logLoading"
            data-testid="log-next-page"
            @click="goLogPage(logPage + 1)"
          >
            下一页
          </button>
        </div>
      </div>
    </template>

    <div v-if="detailVisible" data-testid="rectify-detail-drawer">
      <DetailDrawer
        :model-value="detailVisible"
        title="整改明细"
        :entity-id="selectedRectify?.seqNo ?? ''"
        :subtitle="selectedRectify?.rectifyName ?? ''"
        :status="selectedRectify?.seqNo ?? null"
        :status-label="rectifyStatusLabel(selectedRectify?.seqNo)"
        :status-type="rectifyStatusType(selectedRectify?.seqNo)"
        :width="900"
        @update:model-value="detailVisible = $event"
      >
        <template #header-extra>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-rectify-detail"
            @click="detailVisible = false"
          >
            关闭
          </button>
        </template>
        <div
          v-if="detailError"
          class="portal-alert portal-alert--error"
          data-testid="rectify-detail-error"
        >
          {{ detailError }}
        </div>
        <div data-testid="rectify-detail-table">
          <FinanceTable
            :columns="detailColumns"
            :data="rectifyDetails"
            row-key="sn"
            table-id="monitoring-rectify-details"
            :loading="detailLoading"
            :height="300"
          >
            <template #cell-isRectify="{ row }">
              <StatusTag
                :value="row.isRectify"
                :label="row.isRectify === 'Y' ? '已整改' : '未整改'"
                :type="row.isRectify === 'Y' ? 'success' : 'warning'"
              />
            </template>
            <template #cell-issueType="{ row }">
              <StatusTag
                :value="row.issueType"
                :label="row.issueType === 'INDICATOR' ? '指标问题' : String(row.issueType ?? '-')"
                :type="row.issueType === 'INDICATOR' ? 'primary' : 'info'"
              />
            </template>
          </FinanceTable>
        </div>
        <div class="mon-detail-form" data-testid="rectify-detail-form">
          <h4 class="mon-card-title">新增整改明细</h4>
          <div class="mon-detail-form__grid">
            <div class="portal-field">
              <label>序号</label>
              <input v-model="detailForm.sn" class="portal-input" data-testid="rectify-detail-sn" />
            </div>
            <div class="portal-field">
              <label>问题类型</label>
              <input
                v-model="detailForm.issueType"
                class="portal-input"
                data-testid="rectify-detail-issueType"
              />
            </div>
            <div class="portal-field">
              <label>开始日期</label>
              <input
                v-model="detailForm.rectifyStartDate"
                class="portal-input"
                type="date"
                data-testid="rectify-detail-startDate"
              />
            </div>
            <div class="portal-field">
              <label>结束日期</label>
              <input
                v-model="detailForm.rectifyEndDate"
                class="portal-input"
                type="date"
                data-testid="rectify-detail-endDate"
              />
            </div>
          </div>
          <div class="portal-field">
            <label>问题描述</label>
            <input
              v-model="detailForm.issueText"
              class="portal-input"
              data-testid="rectify-detail-issueText"
            />
          </div>
          <div class="portal-field">
            <label>整改计划</label>
            <input
              v-model="detailForm.rectifyPlan"
              class="portal-input"
              data-testid="rectify-detail-plan"
            />
          </div>
          <button
            type="button"
            class="portal-button portal-button--primary"
            :disabled="detailSaving"
            data-testid="submit-rectify-detail"
            @click="submitDetail"
          >
            {{ detailSaving ? '提交中…' : '提交明细' }}
          </button>
        </div>
      </DetailDrawer>
    </div>
  </section>
</template>

<style scoped>
.mon-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mon-page__title {
  margin: 0;
  font-size: 17px;
}

.mon-page__subtitle {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.mon-tabs {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  align-self: flex-start;
  padding: 3px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface-muted);
}

.mon-tabs .portal-button {
  border-color: transparent;
  background: transparent;
  color: var(--fin-text-secondary);
}

.mon-tabs .portal-button:hover:not(:disabled) {
  color: var(--fin-text);
  border-color: transparent;
  background: var(--fin-surface);
}

.mon-tabs .portal-button--primary {
  border-color: var(--fin-border);
  background: var(--fin-surface);
  color: var(--fin-primary);
  font-weight: 600;
  box-shadow: var(--fin-shadow-sm);
}

.mon-filter-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.mon-filter-input {
  width: 180px;
  min-width: 180px;
  max-width: 100%;
}

.mon-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.mon-pager__actions {
  display: flex;
  gap: 6px;
}

.mon-detail-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 14px;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.mon-detail-form__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.mon-detail-form .portal-field {
  margin-bottom: 0;
}

.mon-card-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}

.portal-drawer--wide {
  width: 860px;
  max-width: 96vw;
}
</style>
