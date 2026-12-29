<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  FinanceChart,
  FinanceTable,
  QueryFilterBar,
  useDict,
  useTablePreference,
  useTheme,
  type FinanceChartOption,
  type FinanceTableColumn,
} from '@risk-platform/shared-ui';
import {
  describeError,
  fetchMonitoringSummary,
  fetchMonitoringTrend,
  fetchRiskAnalysisDetails,
  listRiskAnalysisResults,
  type MonitoringAnalysisDetailRow,
  type MonitoringAnalysisRow,
  type MonitoringOverviewSummary,
  type MonitoringTrendPoint,
} from '../../api/monitoringApi';

const tablePreference = useTablePreference('monitoring-overview');
const { isDark, toggleTheme } = useTheme();
const { items: riskLevelOptions } = useDict('upms', 'RISK_LEVEL');

const bizDate = ref('');
const startDate = ref('');
const endDate = ref('');
const portfolioId = ref('');
const keyword = ref('');
const status = ref('');
const riskLevel = ref('');

const page = ref(1);
const pageSize = ref(20);
const total = ref(0);
const loading = ref(false);
const loadError = ref<string | null>(null);

const summary = ref<MonitoringOverviewSummary>({});
const trend = ref<MonitoringTrendPoint[]>([]);
const results = ref<MonitoringAnalysisRow[]>([]);

const drillVisible = ref(false);
const drillLoading = ref(false);
const drillError = ref<string | null>(null);
const drillTitle = ref('');
const drillRows = ref<MonitoringAnalysisDetailRow[]>([]);

function numberValue(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

const statCards = computed(() => [
  {
    key: 'total',
    label: '监控点总数',
    value: numberValue(summary.value.totalCount),
    tone: 'primary',
    testid: 'monitoring-card-total',
  },
  {
    key: 'warning',
    label: '预警数量',
    value: numberValue(summary.value.warningCount ?? summary.value.warnCount),
    tone: 'warning',
    testid: 'monitoring-card-warning',
  },
  {
    key: 'approval',
    label: '审批数量',
    value: numberValue(summary.value.approvalCount ?? summary.value.approveCount),
    tone: 'info',
    testid: 'monitoring-card-approval',
  },
  {
    key: 'violation',
    label: '违规数量',
    value: numberValue(summary.value.violationCount ?? summary.value.foulCount),
    tone: 'danger',
    testid: 'monitoring-card-violation',
  },
]);

const trendOption = computed<FinanceChartOption>(() => ({
  tooltip: { trigger: 'axis' },
  legend: { data: ['预警', '审批', '违规'] },
  grid: { left: 48, right: 24, top: 40, bottom: 32 },
  xAxis: {
    type: 'category',
    boundaryGap: false,
    data: trend.value.map((point) => String(point.date ?? point.bizDate ?? '')),
  },
  yAxis: { type: 'value' },
  series: [
    {
      name: '预警',
      type: 'line',
      smooth: true,
      data: trend.value.map((point) => numberValue(point.warningCount ?? point.warnCount)),
    },
    {
      name: '审批',
      type: 'line',
      smooth: true,
      data: trend.value.map((point) => numberValue(point.approvalCount ?? point.approveCount)),
    },
    {
      name: '违规',
      type: 'line',
      smooth: true,
      data: trend.value.map((point) => numberValue(point.violationCount ?? point.foulCount)),
    },
  ],
}));

const resultColumns: FinanceTableColumn<MonitoringAnalysisRow>[] = [
  { key: 'portfolioId', title: '组合代码', width: 140, fixed: 'left', sortable: true },
  { key: 'indId', title: '指标代码', width: 150 },
  { key: 'supDate', title: '监督日期', width: 160 },
  { key: 'supFrequency', title: '频度', width: 100 },
  { key: 'supVal', title: '监督值', width: 120, align: 'right' },
  { key: 'supStat', title: '监督状态', width: 120 },
  { key: 'warnCond', title: '预警条件', width: 130 },
  { key: 'approveCond', title: '审批条件', width: 130 },
  { key: 'foulCond', title: '违规条件', width: 130 },
  { key: 'actions', title: '操作', width: 120, fixed: 'right', sortable: false },
];

const drillColumns: FinanceTableColumn<MonitoringAnalysisDetailRow>[] = [
  { key: 'portfolioId', title: '组合代码', width: 140, sortable: false },
  { key: 'indId', title: '指标代码', width: 140, sortable: false },
  { key: 'supDate', title: '监督日期', width: 160, sortable: false },
  { key: 'assetCode', title: '资产代码', width: 140, sortable: false },
  { key: 'assetName', title: '资产名称', width: 180, sortable: false },
  { key: 'supVal', title: '监督值', width: 120, align: 'right', sortable: false },
  { key: 'supStat', title: '监督状态', width: 110, sortable: false },
];

async function loadSummary(): Promise<void> {
  try {
    summary.value = await fetchMonitoringSummary({ bizDate: bizDate.value || undefined });
  } catch {
    summary.value = {};
  }
}

async function loadTrend(): Promise<void> {
  try {
    trend.value = await fetchMonitoringTrend({
      startDate: startDate.value || undefined,
      endDate: endDate.value || undefined,
    });
  } catch {
    trend.value = [];
  }
}

async function loadResults(): Promise<void> {
  loading.value = true;
  loadError.value = null;
  try {
    const result = await listRiskAnalysisResults({
      portfolioId: portfolioId.value.trim() || undefined,
      keyword: keyword.value.trim() || undefined,
      status: status.value.trim() || undefined,
      violationLevel: riskLevel.value.trim() || undefined,
      startDate: startDate.value || undefined,
      endDate: endDate.value || undefined,
      page: page.value,
      pageSize: pageSize.value,
    });
    results.value = result.items ?? [];
    total.value = result.total ?? 0;
  } catch (error) {
    results.value = [];
    total.value = 0;
    loadError.value = describeError(error).message;
  } finally {
    loading.value = false;
  }
}

async function loadAll(): Promise<void> {
  await Promise.all([loadSummary(), loadTrend(), loadResults()]);
}

function onSearch(): void {
  page.value = 1;
  void loadAll();
}

function onReset(): void {
  bizDate.value = '';
  startDate.value = '';
  endDate.value = '';
  portfolioId.value = '';
  keyword.value = '';
  status.value = '';
  riskLevel.value = '';
  page.value = 1;
  void loadAll();
}

function goPage(next: number): void {
  const maxPage = Math.max(1, Math.ceil(total.value / pageSize.value));
  const target = Math.min(Math.max(1, next), maxPage);
  if (target === page.value) {
    return;
  }
  page.value = target;
  void loadResults();
}

async function openDrilldown(row: MonitoringAnalysisRow): Promise<void> {
  const indId = row.indId ?? '';
  drillTitle.value = `${row.portfolioId ?? ''} / ${indId}`;
  drillRows.value = [];
  drillError.value = null;
  drillVisible.value = true;
  if (!indId) {
    return;
  }
  drillLoading.value = true;
  try {
    drillRows.value = await fetchRiskAnalysisDetails(indId, {
      portfolioId: row.portfolioId ?? (portfolioId.value.trim() || undefined),
      startDate: startDate.value || undefined,
      endDate: endDate.value || undefined,
    });
  } catch (error) {
    drillError.value = describeError(error).message;
  } finally {
    drillLoading.value = false;
  }
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <section class="mon-page" data-testid="monitoring-overview-page">
    <header class="mon-page__header">
      <div>
        <h2 class="mon-page__title">监管概览与风险分析</h2>
        <p class="mon-page__subtitle">预警/违规统计、趋势折线与穿透下钻明细</p>
      </div>
      <div class="mon-page__actions">
        <button
          type="button"
          class="portal-button portal-button--small"
          data-testid="monitoring-toggle-theme"
          @click="toggleTheme"
        >
          {{ isDark ? '浅色模式' : '深色模式' }}
        </button>
      </div>
    </header>

    <QueryFilterBar
      title="监管概览筛选"
      :loading="loading"
      :active-count="
        [bizDate, startDate, endDate, portfolioId, keyword, status, riskLevel].filter(Boolean).length
      "
      @search="onSearch"
      @reset="onReset"
    >
      <label class="mon-filter-field">
        <span>平台日</span>
        <input
          v-model="bizDate"
          class="portal-input mon-filter-input"
          type="date"
          data-testid="monitoring-bizdate"
        />
      </label>
      <label class="mon-filter-field">
        <span>开始日期</span>
        <input
          v-model="startDate"
          class="portal-input mon-filter-input"
          type="date"
          data-testid="monitoring-start-date"
        />
      </label>
      <label class="mon-filter-field">
        <span>结束日期</span>
        <input
          v-model="endDate"
          class="portal-input mon-filter-input"
          type="date"
          data-testid="monitoring-end-date"
        />
      </label>
      <label class="mon-filter-field">
        <span>组合代码</span>
        <input
          v-model="portfolioId"
          class="portal-input mon-filter-input"
          type="text"
          data-testid="monitoring-portfolio-id"
        />
      </label>
      <label class="mon-filter-field">
        <span>监督状态</span>
        <select v-model="status" class="portal-input mon-filter-input" data-testid="monitoring-status">
          <option value="">全部</option>
          <option value="NORMAL">正常</option>
          <option value="WARN">预警</option>
          <option value="APPROVE">审批</option>
          <option value="FOUL">违规</option>
        </select>
      </label>
      <label class="mon-filter-field">
        <span>风险等级</span>
        <select
          v-model="riskLevel"
          class="portal-input mon-filter-input"
          data-testid="monitoring-risk-level"
        >
          <option value="">全部</option>
          <option v-for="item in riskLevelOptions" :key="item.code" :value="item.code">
            {{ item.label }}
          </option>
        </select>
      </label>
      <label class="mon-filter-field">
        <span>关键字</span>
        <input
          v-model="keyword"
          class="portal-input mon-filter-input"
          type="text"
          placeholder="组合 / 指标"
          data-testid="monitoring-keyword"
          @keyup.enter="onSearch"
        />
      </label>
    </QueryFilterBar>

    <div class="mon-stat-grid">
      <article
        v-for="card in statCards"
        :key="card.key"
        class="mon-stat-card"
        :class="`mon-stat-card--${card.tone}`"
        :data-testid="card.testid"
      >
        <span class="mon-stat-card__label">{{ card.label }}</span>
        <strong class="mon-stat-card__value">{{ card.value }}</strong>
      </article>
    </div>

    <div class="mon-chart-card" data-testid="monitoring-trend-chart">
      <div class="mon-card-title">预警/违规趋势</div>
      <FinanceChart :option="trendOption" :height="280" />
    </div>

    <div v-if="loadError" class="portal-alert portal-alert--error" data-testid="monitoring-load-error">
      {{ loadError }}
    </div>

    <FinanceTable
      :columns="resultColumns"
      :data="results"
      row-key="indId"
      table-id="monitoring-overview"
      :loading="loading"
      :height="420"
      :preference-loader="tablePreference.preferenceLoader"
      :preference-saver="tablePreference.preferenceSaver"
    >
      <template #cell-actions="{ row }">
        <button
          type="button"
          class="portal-button portal-button--small"
          :data-testid="`monitoring-drilldown-${row.portfolioId}-${row.indId}`"
          @click.stop="openDrilldown(row)"
        >
          穿透下钻
        </button>
      </template>
    </FinanceTable>

    <div class="mon-pager" data-testid="monitoring-pager">
      <span>共 {{ total }} 条，第 {{ page }} 页</span>
      <div class="mon-pager__actions">
        <button
          type="button"
          class="portal-button portal-button--small"
          :disabled="page <= 1 || loading"
          data-testid="monitoring-prev-page"
          @click="goPage(page - 1)"
        >
          上一页
        </button>
        <button
          type="button"
          class="portal-button portal-button--small"
          :disabled="page * pageSize >= total || loading"
          data-testid="monitoring-next-page"
          @click="goPage(page + 1)"
        >
          下一页
        </button>
      </div>
    </div>

    <div
      v-if="drillVisible"
      class="portal-drawer-overlay"
      data-testid="monitoring-drilldown-overlay"
      @click.self="drillVisible = false"
    >
      <aside class="portal-drawer" data-testid="monitoring-drilldown-drawer">
        <div class="portal-drawer__header">
          <h3>穿透下钻明细：{{ drillTitle }}</h3>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-monitoring-drilldown"
            @click="drillVisible = false"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div
            v-if="drillError"
            class="portal-alert portal-alert--error"
            data-testid="monitoring-drilldown-error"
          >
            {{ drillError }}
          </div>
          <div data-testid="monitoring-drilldown-table">
            <FinanceTable
              :columns="drillColumns"
              :data="drillRows"
              row-key="assetCode"
              table-id="monitoring-drilldown"
              :loading="drillLoading"
              :height="360"
            />
          </div>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.mon-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mon-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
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

.mon-page__actions {
  display: flex;
  gap: 8px;
}

.mon-filter-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.mon-filter-input {
  width: 170px;
}

.mon-stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.mon-stat-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.mon-stat-card__label {
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.mon-stat-card__value {
  font-size: 24px;
  font-variant-numeric: tabular-nums;
}

.mon-stat-card--warning .mon-stat-card__value {
  color: var(--fin-warning, #b7791f);
}

.mon-stat-card--danger .mon-stat-card__value {
  color: var(--fin-danger);
}

.mon-chart-card {
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.mon-card-title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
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
</style>
