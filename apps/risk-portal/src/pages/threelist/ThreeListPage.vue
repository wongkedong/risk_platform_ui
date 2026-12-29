<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  FinanceTable,
  ImportExportBar,
  QueryFilterBar,
  useDict,
  useTablePreference,
  type FinanceTableColumn,
} from '@risk-platform/shared-ui';
import {
  activateThreeListBatch,
  createThreeListRiskLog,
  describeError,
  listThreeListBatches,
  listThreeListItems,
  listThreeListRiskLogs,
  listThreeListSummary,
  submitThreeListExport,
  type ThreeListBatchView,
  type ThreeListItemView,
  type ThreeListRiskLogView,
  type ThreeListSummaryView,
} from '../../api/threelistApi';
import { authStore } from '../../stores/authStore';

type TabKey = 'summary' | 'items';

const summaryPreference = useTablePreference('threelist-summary');
const itemPreference = useTablePreference('threelist-items');
const { items: warnLevelOptions } = useDict('upms', 'RISK_LEVEL');
const integrationEnabled = computed(() => authStore.isModuleEnabled('integration'));

const activeTab = ref<TabKey>('summary');

const customerId = ref('');
const secId = ref('');
const batch = ref('');
const riskLevel = ref('');
const custerName = ref('');
const keyword = ref('');

// ------------------------------------------------------------------ summary page
const summaryRows = ref<ThreeListSummaryView[]>([]);
const summaryPage = ref(1);
const summaryPageSize = ref(20);
const summaryTotal = ref(0);
const summaryLoading = ref(false);
const summaryError = ref<string | null>(null);

// ------------------------------------------------------------------ item page
const itemsLoaded = ref(false);
const itemRows = ref<ThreeListItemView[]>([]);
const itemPage = ref(1);
const itemPageSize = ref(20);
const itemTotal = ref(0);
const itemLoading = ref(false);
const itemError = ref<string | null>(null);

// ------------------------------------------------------------------ batches
const batches = ref<ThreeListBatchView[]>([]);
const batchLoading = ref(false);
const batchError = ref<string | null>(null);
const batchMessage = ref<string | null>(null);
const selectedBatch = ref('');
const activating = ref(false);

const activeBatch = computed(() => {
  const valid = batches.value.find((item) => String(item.isValid ?? '') === '1');
  return valid?.batch ?? valid?.batchDate ?? '';
});

// ------------------------------------------------------------------ risk log drawer
const logDrawerVisible = ref(false);
const logLoading = ref(false);
const logSaving = ref(false);
const logError = ref<string | null>(null);
const logRows = ref<ThreeListRiskLogView[]>([]);
const logForm = reactive({
  riskType: '0',
  secId: '',
  customerId: '',
  commentMsg: '',
  warnLevel: 'HIGH',
});

const summaryColumns: FinanceTableColumn<ThreeListSummaryView>[] = [
  { key: 'customerId', title: '客户ID', width: 140, fixed: 'left', sortable: true },
  { key: 'batch', title: '批次', width: 120 },
  { key: 'riskLevel', title: '风险等级', width: 110 },
  { key: 'custerName', title: '客户名称', width: 200 },
  { key: 'groupCompany', title: '集团客户', width: 180 },
  { key: 'amountChange', title: '金额变动', width: 140, align: 'right' },
  { key: 'leadManagement', title: '牵头管理', width: 160 },
  { key: 'isSubmit', title: '提交标识', width: 100 },
];

const itemColumns: FinanceTableColumn<ThreeListItemView>[] = [
  { key: 'customerId', title: '客户ID', width: 130, fixed: 'left', sortable: true },
  { key: 'secId', title: '资产代码', width: 140 },
  { key: 'batch', title: '批次', width: 120 },
  { key: 'custerName', title: '客户名称', width: 180 },
  { key: 'lastPeriodBanlance', title: '上期末业务余额', width: 150, align: 'right' },
  { key: 'riskClass', title: '风险分类', width: 110 },
  { key: 'department', title: '部门', width: 160 },
  { key: 'isSubmit', title: '提交标识', width: 100 },
];

const logColumns: FinanceTableColumn<ThreeListRiskLogView>[] = [
  { key: 'commentTime', title: '点评时间', width: 180, fixed: 'left', sortable: true },
  { key: 'riskType', title: '风险类型', width: 100 },
  { key: 'secId', title: '资产代码', width: 130 },
  { key: 'customerId', title: '客户ID', width: 130 },
  { key: 'warnLevel', title: '预警等级', width: 100 },
  { key: 'commentMsg', title: '点评内容', width: 260 },
];

async function loadSummary(): Promise<void> {
  summaryLoading.value = true;
  summaryError.value = null;
  try {
    const result = await listThreeListSummary({
      customerId: customerId.value.trim() || undefined,
      batch: batch.value || undefined,
      riskLevel: riskLevel.value.trim() || undefined,
      custerName: custerName.value.trim() || undefined,
      keyword: keyword.value.trim() || undefined,
      page: summaryPage.value,
      pageSize: summaryPageSize.value,
    });
    summaryRows.value = result.items ?? [];
    summaryTotal.value = result.total ?? 0;
  } catch (error) {
    summaryRows.value = [];
    summaryTotal.value = 0;
    summaryError.value = describeError(error).message;
  } finally {
    summaryLoading.value = false;
  }
}

async function loadItems(): Promise<void> {
  itemLoading.value = true;
  itemError.value = null;
  try {
    const result = await listThreeListItems({
      customerId: customerId.value.trim() || undefined,
      secId: secId.value.trim() || undefined,
      batch: batch.value || undefined,
      custerName: custerName.value.trim() || undefined,
      keyword: keyword.value.trim() || undefined,
      page: itemPage.value,
      pageSize: itemPageSize.value,
    });
    itemRows.value = result.items ?? [];
    itemTotal.value = result.total ?? 0;
    itemsLoaded.value = true;
  } catch (error) {
    itemRows.value = [];
    itemTotal.value = 0;
    itemError.value = describeError(error).message;
  } finally {
    itemLoading.value = false;
  }
}

async function loadBatches(): Promise<void> {
  batchLoading.value = true;
  batchError.value = null;
  try {
    batches.value = await listThreeListBatches();
    if (!selectedBatch.value && activeBatch.value) {
      selectedBatch.value = activeBatch.value;
    }
  } catch (error) {
    batches.value = [];
    batchError.value = describeError(error).message;
  } finally {
    batchLoading.value = false;
  }
}

async function activateBatch(): Promise<void> {
  const target = selectedBatch.value || activeBatch.value;
  if (!target) {
    batchError.value = '请先选择批次';
    return;
  }
  activating.value = true;
  batchError.value = null;
  batchMessage.value = null;
  try {
    await activateThreeListBatch(target);
    batchMessage.value = `批次 ${target} 已激活`;
    batch.value = target;
    await loadBatches();
    await refreshActive();
  } catch (error) {
    batchError.value = describeError(error).message;
  } finally {
    activating.value = false;
  }
}

function reloadActive(): void {
  if (activeTab.value === 'summary') {
    void loadSummary();
  } else {
    void loadItems();
  }
}

async function refreshActive(): Promise<void> {
  if (activeTab.value === 'summary') {
    await loadSummary();
  } else {
    await loadItems();
  }
}

function onSearch(): void {
  summaryPage.value = 1;
  itemPage.value = 1;
  reloadActive();
}

function onReset(): void {
  customerId.value = '';
  secId.value = '';
  batch.value = '';
  riskLevel.value = '';
  custerName.value = '';
  keyword.value = '';
  summaryPage.value = 1;
  itemPage.value = 1;
  reloadActive();
}

function switchTab(tab: TabKey): void {
  activeTab.value = tab;
  if (tab === 'items' && !itemsLoaded.value && !itemLoading.value) {
    void loadItems();
  }
}

function goSummaryPage(next: number): void {
  const maxPage = Math.max(1, Math.ceil(summaryTotal.value / summaryPageSize.value));
  const target = Math.min(Math.max(1, next), maxPage);
  if (target === summaryPage.value) {
    return;
  }
  summaryPage.value = target;
  void loadSummary();
}

function goItemPage(next: number): void {
  const maxPage = Math.max(1, Math.ceil(itemTotal.value / itemPageSize.value));
  const target = Math.min(Math.max(1, next), maxPage);
  if (target === itemPage.value) {
    return;
  }
  itemPage.value = target;
  void loadItems();
}

async function openLogDrawer(): Promise<void> {
  logDrawerVisible.value = true;
  logError.value = null;
  await loadLogs();
}

async function loadLogs(): Promise<void> {
  logLoading.value = true;
  logError.value = null;
  try {
    logRows.value = await listThreeListRiskLogs({
      riskType: logForm.riskType || undefined,
      customerId: logForm.customerId.trim() || undefined,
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
  if (!logForm.commentMsg.trim()) {
    logError.value = '点评内容不能为空';
    return;
  }
  if (logForm.riskType === '0' && !logForm.customerId.trim()) {
    logError.value = '汇总日志需要填写客户ID';
    return;
  }
  if (logForm.riskType === '1' && !logForm.secId.trim()) {
    logError.value = '明细日志需要填写资产代码';
    return;
  }
  logSaving.value = true;
  logError.value = null;
  try {
    await createThreeListRiskLog({
      riskType: logForm.riskType,
      secId: logForm.secId.trim() || undefined,
      customerId: logForm.customerId.trim() || undefined,
      commentMsg: logForm.commentMsg.trim(),
      warnLevel: logForm.warnLevel,
    });
    logForm.commentMsg = '';
    await loadLogs();
  } catch (error) {
    logError.value = describeError(error).message;
  } finally {
    logSaving.value = false;
  }
}

function exportHandler(): Promise<Record<string, unknown>> {
  return submitThreeListExport({
    type: activeTab.value === 'items' ? 'items' : 'summary',
    fileType: 'CSV',
    exportName: activeTab.value === 'items' ? '三单明细导出' : '三单汇总导出',
    customerId: customerId.value.trim() || undefined,
    secId: secId.value.trim() || undefined,
    batch: batch.value || undefined,
    riskLevel: riskLevel.value.trim() || undefined,
    custerName: custerName.value.trim() || undefined,
    keyword: keyword.value.trim() || undefined,
  });
}

onMounted(() => {
  void loadSummary();
  void loadBatches();
});
</script>

<template>
  <section class="tl-page" data-testid="threelist-page">
    <header class="tl-page__header">
      <div>
        <h2 class="tl-page__title">三单汇总与明细</h2>
        <p class="tl-page__subtitle">三单汇总、明细、批次切换、部门责任人与风险日志、异步导出</p>
      </div>
      <div class="tl-page__actions">
        <span class="portal-pill" data-testid="threelist-active-batch">
          当前有效批次：{{ activeBatch || '--' }}
        </span>
        <select
          v-model="selectedBatch"
          class="portal-input tl-batch-select"
          data-testid="threelist-batch-select"
        >
          <option value="">选择批次</option>
          <option v-for="item in batches" :key="item.batch" :value="item.batch">
            {{ item.batch }} {{ item.isValid === '1' ? '(有效)' : '' }}
          </option>
        </select>
        <button
          type="button"
          class="portal-button portal-button--small portal-button--primary"
          :disabled="activating || !selectedBatch"
          data-testid="activate-batch-button"
          @click="activateBatch"
        >
          {{ activating ? '切换中…' : '切换批次' }}
        </button>
        <button
          type="button"
          class="portal-button portal-button--small"
          data-testid="open-threelist-log-drawer"
          @click="openLogDrawer"
        >
          风险日志
        </button>
      </div>
    </header>

    <div v-if="batchError" class="portal-alert portal-alert--error" data-testid="threelist-batch-error">
      {{ batchError }}
    </div>
    <div
      v-if="batchMessage"
      class="portal-alert portal-alert--success"
      data-testid="threelist-batch-message"
    >
      {{ batchMessage }}
    </div>

    <div class="tl-toolbar">
      <nav class="tl-tabs">
        <button
          type="button"
          class="portal-button portal-button--small"
          :class="{ 'portal-button--primary': activeTab === 'summary' }"
          data-testid="tab-threelist-summary"
          @click="switchTab('summary')"
        >
          三单汇总
        </button>
        <button
          type="button"
          class="portal-button portal-button--small"
          :class="{ 'portal-button--primary': activeTab === 'items' }"
          data-testid="tab-threelist-items"
          @click="switchTab('items')"
        >
          三单明细
        </button>
      </nav>
      <ImportExportBar
        :integration-enabled="integrationEnabled"
        :show-template="false"
        :can-import="false"
        :export-handler="exportHandler"
        export-label="异步导出"
        export-title="三单导出"
      />
    </div>

    <QueryFilterBar
      title="三单筛选"
      :loading="activeTab === 'summary' ? summaryLoading : itemLoading"
      :active-count="[customerId, secId, batch, riskLevel, custerName, keyword].filter(Boolean).length"
      @search="onSearch"
      @reset="onReset"
    >
      <label class="tl-filter-field">
        <span>客户ID</span>
        <input
          v-model="customerId"
          class="portal-input tl-filter-input"
          type="text"
          data-testid="threelist-customerId"
        />
      </label>
      <label class="tl-filter-field">
        <span>资产代码</span>
        <input
          v-model="secId"
          class="portal-input tl-filter-input"
          type="text"
          data-testid="threelist-secId"
        />
      </label>
      <label class="tl-filter-field">
        <span>批次</span>
        <input
          v-model="batch"
          class="portal-input tl-filter-input"
          type="date"
          data-testid="threelist-batch"
        />
      </label>
      <label class="tl-filter-field">
        <span>风险等级</span>
        <input
          v-model="riskLevel"
          class="portal-input tl-filter-input"
          type="text"
          data-testid="threelist-riskLevel"
        />
      </label>
      <label class="tl-filter-field">
        <span>客户名称</span>
        <input
          v-model="custerName"
          class="portal-input tl-filter-input"
          type="text"
          data-testid="threelist-custerName"
        />
      </label>
      <label class="tl-filter-field">
        <span>关键字</span>
        <input
          v-model="keyword"
          class="portal-input tl-filter-input"
          type="text"
          data-testid="threelist-keyword"
          @keyup.enter="onSearch"
        />
      </label>
    </QueryFilterBar>

    <template v-if="activeTab === 'summary'">
      <div
        v-if="summaryError"
        class="portal-alert portal-alert--error"
        data-testid="threelist-summary-error"
      >
        {{ summaryError }}
      </div>
      <div data-testid="threelist-summary-table">
        <FinanceTable
          :columns="summaryColumns"
          :data="summaryRows"
          row-key="customerId"
          table-id="threelist-summary"
          :loading="summaryLoading"
          :height="420"
          :preference-loader="summaryPreference.preferenceLoader"
          :preference-saver="summaryPreference.preferenceSaver"
        />
      </div>
      <div class="tl-pager" data-testid="threelist-summary-pager">
        <span>共 {{ summaryTotal }} 条，第 {{ summaryPage }} 页</span>
        <div class="tl-pager__actions">
          <button
            type="button"
            class="portal-button portal-button--small"
            :disabled="summaryPage <= 1 || summaryLoading"
            data-testid="threelist-summary-prev"
            @click="goSummaryPage(summaryPage - 1)"
          >
            上一页
          </button>
          <button
            type="button"
            class="portal-button portal-button--small"
            :disabled="summaryPage * summaryPageSize >= summaryTotal || summaryLoading"
            data-testid="threelist-summary-next"
            @click="goSummaryPage(summaryPage + 1)"
          >
            下一页
          </button>
        </div>
      </div>
    </template>

    <template v-else>
      <div v-if="itemError" class="portal-alert portal-alert--error" data-testid="threelist-item-error">
        {{ itemError }}
      </div>
      <div data-testid="threelist-items-table">
        <FinanceTable
          :columns="itemColumns"
          :data="itemRows"
          row-key="secId"
          table-id="threelist-items"
          :loading="itemLoading"
          :height="420"
          :preference-loader="itemPreference.preferenceLoader"
          :preference-saver="itemPreference.preferenceSaver"
        />
      </div>
      <div class="tl-pager" data-testid="threelist-items-pager">
        <span>共 {{ itemTotal }} 条，第 {{ itemPage }} 页</span>
        <div class="tl-pager__actions">
          <button
            type="button"
            class="portal-button portal-button--small"
            :disabled="itemPage <= 1 || itemLoading"
            data-testid="threelist-items-prev"
            @click="goItemPage(itemPage - 1)"
          >
            上一页
          </button>
          <button
            type="button"
            class="portal-button portal-button--small"
            :disabled="itemPage * itemPageSize >= itemTotal || itemLoading"
            data-testid="threelist-items-next"
            @click="goItemPage(itemPage + 1)"
          >
            下一页
          </button>
        </div>
      </div>
    </template>

    <div
      v-if="logDrawerVisible"
      class="portal-drawer-overlay"
      data-testid="threelist-log-drawer-overlay"
      @click.self="logDrawerVisible = false"
    >
      <aside class="portal-drawer portal-drawer--wide" data-testid="threelist-log-drawer">
        <div class="portal-drawer__header">
          <h3>三单风险日志</h3>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-threelist-log-drawer"
            @click="logDrawerVisible = false"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div class="tl-log-form">
            <div class="portal-field">
              <label>风险类型</label>
              <select
                v-model="logForm.riskType"
                class="portal-input"
                data-testid="threelist-log-riskType"
              >
                <option value="0">0 - 汇总</option>
                <option value="1">1 - 明细</option>
              </select>
            </div>
            <div class="portal-field">
              <label>客户ID</label>
              <input
                v-model="logForm.customerId"
                class="portal-input"
                data-testid="threelist-log-customerId"
              />
            </div>
            <div class="portal-field">
              <label>资产代码</label>
              <input
                v-model="logForm.secId"
                class="portal-input"
                data-testid="threelist-log-secId"
              />
            </div>
            <div class="portal-field">
              <label>预警等级</label>
              <select
                v-model="logForm.warnLevel"
                class="portal-input"
                data-testid="threelist-log-warnLevel"
              >
                <option v-for="item in warnLevelOptions" :key="item.code" :value="item.code">
                  {{ item.label }}
                </option>
                <option value="HIGH">HIGH</option>
                <option value="LOW">LOW</option>
              </select>
            </div>
            <div class="portal-field tl-log-form__full">
              <label>点评内容</label>
              <input
                v-model="logForm.commentMsg"
                class="portal-input"
                data-testid="threelist-log-comment"
              />
            </div>
            <button
              type="button"
              class="portal-button portal-button--primary"
              :disabled="logSaving"
              data-testid="submit-threelist-risk-log"
              @click="submitLog"
            >
              {{ logSaving ? '提交中…' : '新增风险日志' }}
            </button>
          </div>
          <div
            v-if="logError"
            class="portal-alert portal-alert--error"
            data-testid="threelist-log-error"
          >
            {{ logError }}
          </div>
          <div data-testid="threelist-log-table">
            <FinanceTable
              :columns="logColumns"
              :data="logRows"
              row-key="commentMsg"
              table-id="threelist-logs"
              :loading="logLoading"
              :height="320"
            />
          </div>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.tl-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tl-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.tl-page__title {
  margin: 0;
  font-size: 17px;
}

.tl-page__subtitle {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.tl-page__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.tl-batch-select {
  width: 150px;
  height: 28px;
}

.tl-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.tl-tabs {
  display: flex;
  gap: 8px;
}

.tl-filter-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.tl-filter-input {
  width: 160px;
}

.tl-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.tl-pager__actions {
  display: flex;
  gap: 6px;
}

.tl-log-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  align-items: end;
  margin-bottom: 10px;
}

.tl-log-form .portal-field {
  margin-bottom: 0;
}

.tl-log-form__full {
  grid-column: 1 / -1;
}

.portal-drawer--wide {
  width: 860px;
  max-width: 96vw;
}
</style>
