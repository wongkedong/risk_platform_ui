<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  FinanceChart,
  FinanceTable,
  QueryFilterBar,
  useTablePreference,
  type FinanceChartOption,
  type FinanceTableColumn,
} from '@risk-platform/shared-ui';
import {
  describeError,
  fetchWinRateMetrics,
  fetchWinRateSummary,
  fetchWinRateTimeseries,
  type WinRateMetricView,
  type WinRateSummaryView,
  type WinRateTimeseriesPoint,
} from '../../api/performanceApi';

const metricPreference = useTablePreference('performance-winrate-metrics');

const portId = ref('DEMO_PTL_001');
const bizDate = ref('2026-12-30');
const startDate = ref('2026-12-03');
const endDate = ref('2026-12-30');

const page = ref(1);
const pageSize = ref(20);
const total = ref(0);
const loading = ref(false);
const loadError = ref<string | null>(null);

const summaryRows = ref<WinRateSummaryView[]>([]);
const timeseries = ref<WinRateTimeseriesPoint[]>([]);
const metrics = ref<WinRateMetricView[]>([]);

const summary = computed<WinRateSummaryView>(() => summaryRows.value[0] ?? {});

function numberValue(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

const kpiCards = computed(() => [
  {
    key: 'return1m',
    label: '近1月收益',
    value: summary.value.portReturn1M ?? '-',
    testid: 'winrate-kpi-return1m',
  },
  {
    key: 'winrate1m',
    label: '近1月胜率',
    value: summary.value.winRate1M ?? '-',
    testid: 'winrate-kpi-winrate1m',
  },
  {
    key: 'nav',
    label: '最新净值',
    value: summary.value.nav ?? '-',
    testid: 'winrate-kpi-nav',
  },
  {
    key: 'sharpe',
    label: '夏普比率(1月)',
    value: summary.value.sharpe1M ?? '-',
    testid: 'winrate-kpi-sharpe',
  },
  {
    key: 'drawdown',
    label: '最大回撤(1月)',
    value: summary.value.maxDrawdown1M ?? '-',
    testid: 'winrate-kpi-drawdown',
  },
]);

const trendOption = computed<FinanceChartOption>(() => ({
  tooltip: { trigger: 'axis' },
  legend: { data: ['净值', '日收益率', '最大回撤'] },
  grid: { left: 52, right: 24, top: 40, bottom: 32 },
  xAxis: {
    type: 'category',
    boundaryGap: false,
    data: timeseries.value.map((point) => String(point.validDate ?? '')),
  },
  yAxis: { type: 'value' },
  series: [
    {
      name: '净值',
      type: 'line',
      smooth: true,
      data: timeseries.value.map((point) => numberValue(point.nav)),
    },
    {
      name: '日收益率',
      type: 'line',
      smooth: true,
      data: timeseries.value.map((point) => numberValue(point.portReturn1D)),
    },
    {
      name: '最大回撤',
      type: 'line',
      smooth: true,
      data: timeseries.value.map((point) => numberValue(point.maxDrawdown1M)),
    },
  ],
}));

const metricColumns: FinanceTableColumn<WinRateMetricView>[] = [
  { key: 'validDate', title: '日期', width: 120, fixed: 'left', sortable: true },
  { key: 'portId', title: '组合代码', width: 140 },
  { key: 'portReturn1M', title: '近1月收益', width: 120, align: 'right' },
  { key: 'winRate1M', title: '胜率(1月)', width: 110, align: 'right' },
  { key: 'winRate3M', title: '胜率(3月)', width: 110, align: 'right' },
  { key: 'winRate12M', title: '胜率(12月)', width: 120, align: 'right' },
  { key: 'winRateTic', title: '胜率(成立以来)', width: 130, align: 'right' },
  { key: 'sharpe1M', title: '夏普(1月)', width: 110, align: 'right' },
  { key: 'semivar1M', title: '半方差(1月)', width: 120, align: 'right' },
  { key: 'maxDrawdown1M', title: '最大回撤(1月)', width: 130, align: 'right' },
];

async function loadSummary(): Promise<void> {
  try {
    summaryRows.value = await fetchWinRateSummary({
      portIds: portId.value.trim() || undefined,
      portId: portId.value.trim() || undefined,
      bizDate: bizDate.value || undefined,
    });
  } catch {
    summaryRows.value = [];
  }
}

async function loadTimeseries(): Promise<void> {
  const id = portId.value.trim();
  if (!id) {
    timeseries.value = [];
    return;
  }
  try {
    timeseries.value = await fetchWinRateTimeseries({
      portId: id,
      startDate: startDate.value || undefined,
      endDate: endDate.value || undefined,
    });
  } catch {
    timeseries.value = [];
  }
}

async function loadMetrics(): Promise<void> {
  loadError.value = null;
  try {
    const result = await fetchWinRateMetrics({
      portIds: portId.value.trim() || undefined,
      portId: portId.value.trim() || undefined,
      startDate: startDate.value || undefined,
      endDate: endDate.value || undefined,
      page: page.value,
      pageSize: pageSize.value,
    });
    metrics.value = result.items ?? [];
    total.value = result.total ?? 0;
  } catch (error) {
    metrics.value = [];
    total.value = 0;
    loadError.value = describeError(error).message;
  }
}

async function loadAll(): Promise<void> {
  loading.value = true;
  try {
    await Promise.all([loadSummary(), loadTimeseries(), loadMetrics()]);
  } finally {
    loading.value = false;
  }
}

function onSearch(): void {
  page.value = 1;
  void loadAll();
}

function onReset(): void {
  portId.value = 'DEMO_PTL_001';
  bizDate.value = '2026-12-30';
  startDate.value = '2026-12-03';
  endDate.value = '2026-12-30';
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
  void loadMetrics();
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <section class="perf-page" data-testid="winrate-analysis-page">
    <header class="perf-page__header">
      <div>
        <h2 class="perf-page__title">组合绩效与胜率分析</h2>
        <p class="perf-page__subtitle">组合/日期筛选、核心 KPI 摘要、净值/收益/回撤折线与胜率指标</p>
      </div>
    </header>

    <QueryFilterBar
      title="绩效与胜率筛选"
      :loading="loading"
      :active-count="[portId, bizDate, startDate, endDate].filter(Boolean).length"
      @search="onSearch"
      @reset="onReset"
    >
      <label class="perf-filter-field">
        <span>组合代码</span>
        <input
          v-model="portId"
          class="portal-input perf-filter-input"
          type="text"
          data-testid="winrate-port-id"
          @keyup.enter="onSearch"
        />
      </label>
      <label class="perf-filter-field">
        <span>平台日</span>
        <input
          v-model="bizDate"
          class="portal-input perf-filter-input"
          type="date"
          data-testid="winrate-biz-date"
        />
      </label>
      <label class="perf-filter-field">
        <span>开始日期</span>
        <input
          v-model="startDate"
          class="portal-input perf-filter-input"
          type="date"
          data-testid="winrate-start-date"
        />
      </label>
      <label class="perf-filter-field">
        <span>结束日期</span>
        <input
          v-model="endDate"
          class="portal-input perf-filter-input"
          type="date"
          data-testid="winrate-end-date"
        />
      </label>
    </QueryFilterBar>

    <div class="perf-stat-grid">
      <article
        v-for="card in kpiCards"
        :key="card.key"
        class="perf-stat-card"
        :data-testid="card.testid"
      >
        <span class="perf-stat-card__label">{{ card.label }}</span>
        <strong class="perf-stat-card__value">{{ card.value }}</strong>
      </article>
    </div>

    <div class="perf-chart-card" data-testid="winrate-trend-chart">
      <div class="perf-card-title">净值 / 收益 / 回撤走势</div>
      <FinanceChart :option="trendOption" :height="280" :loading="loading" />
    </div>

    <div v-if="loadError" class="portal-alert portal-alert--error" data-testid="winrate-load-error">
      {{ loadError }}
    </div>

    <div data-testid="winrate-metrics-table">
      <FinanceTable
        :columns="metricColumns"
        :data="metrics"
        row-key="validDate"
        table-id="performance-winrate-metrics"
        :loading="loading"
        :height="420"
        :preference-loader="metricPreference.preferenceLoader"
        :preference-saver="metricPreference.preferenceSaver"
      />
    </div>

    <div class="perf-pager" data-testid="winrate-pager">
      <span>共 {{ total }} 条，第 {{ page }} 页</span>
      <div class="perf-pager__actions">
        <button
          type="button"
          class="portal-button portal-button--small"
          :disabled="page <= 1 || loading"
          data-testid="winrate-prev-page"
          @click="goPage(page - 1)"
        >
          上一页
        </button>
        <button
          type="button"
          class="portal-button portal-button--small"
          :disabled="page * pageSize >= total || loading"
          data-testid="winrate-next-page"
          @click="goPage(page + 1)"
        >
          下一页
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.perf-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.perf-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.perf-page__title {
  margin: 0;
  font-size: 17px;
}

.perf-page__subtitle {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.perf-filter-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.perf-filter-input {
  width: 170px;
}

.perf-stat-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}

.perf-stat-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.perf-stat-card__label {
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.perf-stat-card__value {
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}

.perf-chart-card {
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.perf-card-title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
}

.perf-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.perf-pager__actions {
  display: flex;
  gap: 6px;
}
</style>
