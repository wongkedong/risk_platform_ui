<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  FinanceChart,
  KpiMetricStrip,
  httpClient,
  useTheme,
  type FinanceChartOption,
  type KpiMetricItem,
} from '@risk-platform/shared-ui';
import { authStore } from '../stores/authStore';
import { getDashboardWidgets } from '../extensions/registry';
import { portalMenuGroups } from '../router';
import { fetchBizDate } from '../api/portalApi';
import { listPortfolios, pageItems, type PortfolioView } from '../api/masterdataApi';
import {
  fetchMonitoringSummary,
  type MonitoringOverviewSummary,
} from '../api/monitoringApi';
import {
  listFiveLevelClassifications,
  type FiveLevelView,
} from '../api/fivelevelApi';
import { listThreeListSummary } from '../api/threelistApi';
import {
  fetchBrinson,
  fetchWinRateTimeseries,
  type WinRateTimeseriesPoint,
} from '../api/performanceApi';
import {
  fetchStressPortfolios,
  listStressTasks,
  type StressTaskView,
} from '../api/stresstestApi';

interface DqRunLatest {
  runId?: string | null;
  bizDate?: string | null;
  status?: string | null;
  totalRules?: number | string;
  passedRules?: number | string;
  failedRules?: number | string;
}

type WidgetTone = 'primary' | 'success' | 'warning' | 'danger';

interface DashboardWidgetCard {
  id: string;
  title: string;
  description: string;
  route: string;
  moduleId?: string;
  order: number;
  metric?: string;
  metricLabel?: string;
  tone?: WidgetTone;
}

const router = useRouter();
const { chartPalette } = useTheme();

const user = computed(() => authStore.user.value);
const roles = computed(() => authStore.roles.value);
const displayName = computed(() => user.value?.username || user.value?.userId || '用户');
const roleText = computed(() =>
  roles.value.length > 0 ? roles.value.map((role) => role.roleName).join(' / ') : '普通用户',
);
const enabledModules = computed(() => authStore.enabledModules.value);
const enabledModuleIds = computed(() => new Set(enabledModules.value.map((module) => module.moduleId)));

const loading = ref(false);
const bizDate = ref('');
const activeKpi = ref('');
const rightChartMode = ref<'monitoring' | 'stress'>('monitoring');

const portfolios = ref<PortfolioView[]>([]);
const totalPortfolios = ref(0);
const representativePortId = ref('');
const monitoringSummary = ref<MonitoringOverviewSummary>({});
const fiveLevelClassifications = ref<FiveLevelView[]>([]);
const fiveLevelTotal = ref(0);
const threeListTotal = ref(0);
const dqRun = ref<DqRunLatest | null>(null);
const perfPoints = ref<WinRateTimeseriesPoint[]>([]);
const brinsonBenchmarkReturn = ref<number | null>(null);
const latestStressTask = ref<StressTaskView | null>(null);
const stressImpact = ref({
  light: 0,
  middle: 0,
  heavy: 0,
  portfolioCount: 0,
});

function isModuleEnabled(moduleId: string): boolean {
  return enabledModuleIds.value.has(moduleId);
}

function canAccess(moduleId: string, permission: string): boolean {
  return isModuleEnabled(moduleId) && authStore.hasPermission(permission);
}

const canMasterdata = computed(() => canAccess('masterdata', 'md:portfolio:view'));
const canMonitoring = computed(() => canAccess('monitoring', 'monitoring:overview:view'));
const canFiveLevel = computed(() => canAccess('fivelevel', 'fivelevel:view'));
const canThreeList = computed(() => canAccess('threelist', 'threelist:view'));
const canPerformance = computed(() => canAccess('performance', 'performance:winrate:view'));
const canStress = computed(
  () =>
    canAccess('stresstest', 'stresstest:task:view') ||
    canAccess('stresstest', 'stresstest:result:view'),
);
const canDq = computed(() => isModuleEnabled('platform-core'));

function numberValue(value: unknown): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  const parsed = Number(String(value).replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shiftDate(dateText: string, days: number): string {
  const parsed = dateText ? new Date(`${dateText}T00:00:00`) : new Date();
  if (Number.isNaN(parsed.getTime())) {
    return formatDate(new Date());
  }
  parsed.setDate(parsed.getDate() + days);
  return formatDate(parsed);
}

async function loadBizDate(): Promise<void> {
  try {
    const result = await fetchBizDate();
    bizDate.value = result?.bizDate || '';
  } catch {
    bizDate.value = '';
  }
  if (!bizDate.value) {
    bizDate.value = formatDate(new Date());
  }
}

async function loadPortfolios(): Promise<void> {
  if (!canMasterdata.value) {
    portfolios.value = [];
    totalPortfolios.value = 0;
    return;
  }
  try {
    const result = await listPortfolios({ page: 1, pageSize: 200 });
    const items = pageItems(result);
    portfolios.value = items;
    totalPortfolios.value = Number(result?.total ?? items.length);
    if (items.length > 0 && items[0].portId) {
      representativePortId.value = items[0].portId;
    }
  } catch {
    portfolios.value = [];
    totalPortfolios.value = 0;
  }
}

async function loadMonitoring(): Promise<void> {
  if (!canMonitoring.value) {
    monitoringSummary.value = {};
    return;
  }
  try {
    monitoringSummary.value = await fetchMonitoringSummary({
      bizDate: bizDate.value || undefined,
    });
  } catch {
    monitoringSummary.value = {};
  }
}

async function loadFiveLevel(): Promise<void> {
  if (!canFiveLevel.value) {
    fiveLevelClassifications.value = [];
    fiveLevelTotal.value = 0;
    return;
  }
  try {
    const result = await listFiveLevelClassifications({ page: 1, pageSize: 200 });
    const items = Array.isArray(result?.items) ? result.items : [];
    fiveLevelClassifications.value = items;
    fiveLevelTotal.value = Number(result?.total ?? items.length);
  } catch {
    fiveLevelClassifications.value = [];
    fiveLevelTotal.value = 0;
  }
}

async function loadThreeList(): Promise<void> {
  if (!canThreeList.value) {
    threeListTotal.value = 0;
    return;
  }
  try {
    const result = await listThreeListSummary({ page: 1, pageSize: 1 });
    threeListTotal.value = Number(result?.total ?? 0);
  } catch {
    threeListTotal.value = 0;
  }
}

async function loadDq(): Promise<void> {
  if (!canDq.value) {
    dqRun.value = null;
    return;
  }
  try {
    dqRun.value = await httpClient.get<DqRunLatest>('/api/v1/platform/dq/runs/latest');
  } catch {
    dqRun.value = null;
  }
}

async function loadPerformance(): Promise<void> {
  if (!canPerformance.value) {
    perfPoints.value = [];
    brinsonBenchmarkReturn.value = null;
    return;
  }
  const candidates = portfolios.value
    .map((item) => item.portId)
    .filter((portId): portId is string => Boolean(portId));
  const fallback = ['DEMO_PTL_001', 'DEMO_PTL_002', 'DEMO_PTL_003'];
  const portIds = (candidates.length > 0 ? candidates : fallback).slice(0, 3);
  const endDate = bizDate.value || formatDate(new Date());
  const startDate = shiftDate(endDate, -75);
  let found: WinRateTimeseriesPoint[] = [];
  let matchedPortId = '';
  for (const portId of portIds) {
    try {
      const points = await fetchWinRateTimeseries({ portId, startDate, endDate });
      if (points.length > 0) {
        found = points;
        matchedPortId = portId;
        break;
      }
    } catch {
      // try next representative portfolio
    }
  }
  perfPoints.value = found;
  if (matchedPortId) {
    representativePortId.value = matchedPortId;
  }
  brinsonBenchmarkReturn.value = null;
  if (matchedPortId && found.length > 0) {
    try {
      const brinson = await fetchBrinson({
        portId: matchedPortId,
        startDate: found[0]?.validDate || startDate,
        endDate: found[found.length - 1]?.validDate || endDate,
      });
      const row = Array.isArray(brinson?.portfolio) ? brinson.portfolio[0] : undefined;
      if (row && row.benchmarkReturn !== null && row.benchmarkReturn !== undefined) {
        const parsed = Number(String(row.benchmarkReturn).replace(/,/g, ''));
        if (Number.isFinite(parsed)) {
          brinsonBenchmarkReturn.value = parsed;
        }
      }
    } catch {
      brinsonBenchmarkReturn.value = null;
    }
  }
}

async function loadStress(): Promise<void> {
  if (!canStress.value) {
    latestStressTask.value = null;
    stressImpact.value = { light: 0, middle: 0, heavy: 0, portfolioCount: 0 };
    return;
  }
  try {
    const page = await listStressTasks({ page: 1, pageSize: 5 });
    const tasks = Array.isArray(page?.items) ? page.items : [];
    const completed =
      tasks.find((task) => String(task.status ?? task.state ?? '').toUpperCase() === 'SUCCEEDED') ??
      tasks[0];
    if (!completed?.taskId) {
      return;
    }
    latestStressTask.value = completed;
    const testId = completed.testId || completed.taskId;
    const result = await fetchStressPortfolios(testId);
    const items = Array.isArray(result?.items) ? result.items : [];
    let light = 0;
    let middle = 0;
    let heavy = 0;
    for (const item of items) {
      light += Math.abs(numberValue(item.nvFallAmtLight));
      middle += Math.abs(numberValue(item.nvFallAmtMiddle));
      heavy += Math.abs(numberValue(item.nvFallAmtHeavy));
    }
    stressImpact.value = {
      light: light / 10000,
      middle: middle / 10000,
      heavy: heavy / 10000,
      portfolioCount: items.length,
    };
  } catch {
    stressImpact.value = { light: 0, middle: 0, heavy: 0, portfolioCount: 0 };
  }
}

async function loadDashboard(): Promise<void> {
  loading.value = true;
  try {
    await loadBizDate();
    await Promise.all([
      loadPortfolios(),
      loadMonitoring(),
      loadFiveLevel(),
      loadThreeList(),
      loadDq(),
      loadStress(),
    ]);
    await loadPerformance();
    if (!isModuleEnabled('monitoring') && isModuleEnabled('stresstest')) {
      rightChartMode.value = 'stress';
    } else if (isModuleEnabled('monitoring')) {
      rightChartMode.value = 'monitoring';
    }
  } finally {
    loading.value = false;
  }
}

const totalAssetsYi = computed(() => {
  const total = portfolios.value.reduce((sum, item) => sum + numberValue(item.initNetAsset), 0);
  return total / 100000000;
});

const fiveLevelAttentionCount = computed(
  () =>
    fiveLevelClassifications.value.filter((item) => {
      const review = String(item.periodReviewRes ?? '').trim();
      return review === '2' || review === '3' || review === '4' || review === '5';
    }).length,
);

const fiveLevelAttentionRatio = computed(() => {
  const denominator = fiveLevelClassifications.value.length || fiveLevelTotal.value;
  if (denominator <= 0) {
    return 0;
  }
  return (fiveLevelAttentionCount.value / denominator) * 100;
});

const dqSummary = computed(() => {
  const totalRules = numberValue(dqRun.value?.totalRules);
  const failedRules = numberValue(dqRun.value?.failedRules);
  const passedRules =
    dqRun.value?.passedRules !== undefined
      ? numberValue(dqRun.value?.passedRules)
      : Math.max(0, totalRules - failedRules);
  const health = totalRules > 0 ? (passedRules / totalRules) * 100 : 100;
  return { totalRules, failedRules, passedRules, health, hasRun: Boolean(dqRun.value?.runId) };
});

const monitoringAlerts = computed(() => {
  const summary = monitoringSummary.value;
  const warning = numberValue(summary.warningCount ?? summary.warnCount);
  const approval = numberValue(summary.approvalCount ?? summary.approveCount);
  const violation = numberValue(summary.violationCount ?? summary.foulCount);
  return { warning, approval, violation, total: warning + approval + violation };
});

const kpiItems = computed<KpiMetricItem[]>(() => {
  const items: KpiMetricItem[] = [];
  if (isModuleEnabled('masterdata')) {
    items.push({
      key: 'portfolio-count',
      title: '受管组合数',
      value: totalPortfolios.value || portfolios.value.length,
      unit: '只',
      hint: `已启用切片 ${enabledModules.value.length} 个`,
      tone: 'primary',
    });
    items.push({
      key: 'total-asset',
      title: '总资产规模',
      value: totalAssetsYi.value.toFixed(2),
      unit: '亿元',
      compareLabel: `汇总 ${portfolios.value.length} 只组合初始净资产`,
      tone: 'default',
    });
  }
  if (isModuleEnabled('monitoring')) {
    items.push({
      key: 'monitoring-alerts',
      title: '当日监控预警/超限',
      value: monitoringAlerts.value.total,
      unit: '项',
      delta: monitoringAlerts.value.violation,
      deltaText: `违规 ${monitoringAlerts.value.violation}`,
      trend: monitoringAlerts.value.violation > 0 ? 'up' : 'flat',
      compareLabel: `预警 ${monitoringAlerts.value.warning} · 审批 ${monitoringAlerts.value.approval}`,
      tone: monitoringAlerts.value.total > 0 ? 'up' : 'down',
    });
  }
  if (isModuleEnabled('fivelevel')) {
    items.push({
      key: 'fivelevel-attention',
      title: '五级分类关注及以下占比',
      value: `${fiveLevelAttentionRatio.value.toFixed(1)}%`,
      compareLabel: `关注及以下 ${fiveLevelAttentionCount.value} / ${fiveLevelClassifications.value.length || fiveLevelTotal.value} 笔`,
      tone: fiveLevelAttentionRatio.value > 0 ? 'warning' : 'down',
    });
  }
  if (isModuleEnabled('platform-core')) {
    const dq = dqSummary.value;
    items.push({
      key: 'dq-health',
      title: '数据质量健康度',
      value: `${dq.health.toFixed(1)}%`,
      deltaText: dq.failedRules > 0 ? `${dq.failedRules} 条规则异常` : `${dq.passedRules}/${dq.totalRules} 条通过`,
      trend: dq.failedRules > 0 ? 'up' : dq.hasRun ? 'down' : 'flat',
      compareLabel: dqRun.value?.bizDate ? `最近巡检 ${dqRun.value.bizDate}` : '尚未执行巡检',
      tone: dq.failedRules > 0 ? 'up' : dq.hasRun ? 'down' : 'default',
    });
  }
  return items;
});

function onKpiActiveChange(key: string): void {
  activeKpi.value = key;
}

const KPI_WIDGET_MAP: Record<string, string> = {
  'monitoring-alerts': 'monitoring-overview',
  'fivelevel-attention': 'fivelevel-summary',
  'dq-health': 'dq-health',
  'portfolio-count': 'monitoring-overview',
  'total-asset': 'monitoring-overview',
};

const highlightedWidgetId = computed(() =>
  activeKpi.value ? KPI_WIDGET_MAP[activeKpi.value] ?? '' : '',
);

const performanceSeries = computed(() => {
  const sorted = [...perfPoints.value]
    .filter((point) => point.validDate)
    .sort((a, b) => String(a.validDate).localeCompare(String(b.validDate)))
    .slice(-30);
  const valid = sorted
    .map((point) => ({
      date: String(point.validDate).slice(0, 10),
      nav:
        point.nav === null || point.nav === undefined || point.nav === ''
          ? null
          : numberValue(point.nav),
    }))
    .filter((point): point is { date: string; nav: number } => point.nav !== null && point.nav > 0);
  if (valid.length === 0) {
    return { labels: [] as string[], nav: [] as number[], excess: [] as number[] };
  }
  const baseNav = valid[0].nav;
  const stepCount = Math.max(valid.length - 1, 1);
  const benchmark = brinsonBenchmarkReturn.value;
  const dailyBenchmark =
    benchmark !== null && benchmark > -1 ? Math.pow(1 + benchmark, 1 / stepCount) - 1 : 0;
  const nav = valid.map((point) => Number(point.nav.toFixed(4)));
  const excess = valid.map((point, index) => {
    const portCumulative = baseNav !== 0 ? point.nav / baseNav - 1 : 0;
    const benchCumulative = Math.pow(1 + dailyBenchmark, index) - 1;
    return Number(((portCumulative - benchCumulative) * 100).toFixed(4));
  });
  return {
    labels: valid.map((point) => point.date),
    nav,
    excess,
  };
});

const leftChartOption = computed<FinanceChartOption>(() => {
  const data = performanceSeries.value;
  return {
    tooltip: { trigger: 'axis' },
    legend: { top: 0, data: ['组合净值', '超额收益(%)'] },
    grid: { left: 48, right: 58, top: 38, bottom: 28 },
    xAxis: { type: 'category', boundaryGap: false, data: data.labels },
    yAxis: [
      { type: 'value', name: '净值', scale: true, position: 'left' },
      {
        type: 'value',
        name: '超额%',
        position: 'right',
        axisLabel: { formatter: '{value}%' },
      },
    ],
    series: [
      {
        name: '组合净值',
        type: 'line',
        smooth: true,
        showSymbol: false,
        yAxisIndex: 0,
        data: data.nav,
        lineStyle: { width: 2 },
      },
      {
        name: '超额收益(%)',
        type: 'line',
        smooth: true,
        showSymbol: false,
        yAxisIndex: 1,
        data: data.excess,
        lineStyle: { width: 2 },
      },
    ],
  };
});

const showStressTab = computed(() => canStress.value && stressImpact.value.portfolioCount > 0);
const showRightTabs = computed(() => canMonitoring.value && showStressTab.value);

const rightChartOption = computed<FinanceChartOption>(() => {
  const palette = chartPalette.value;
  if (rightChartMode.value === 'stress' && canStress.value) {
    const impact = stressImpact.value;
    return {
      tooltip: { trigger: 'axis' },
      legend: { top: 0, data: ['冲击金额(万元)'] },
      grid: { left: 58, right: 20, top: 38, bottom: 28 },
      xAxis: { type: 'category', data: ['轻度冲击', '中度冲击', '重度冲击'] },
      yAxis: { type: 'value', name: '万元' },
      series: [
        {
          name: '冲击金额(万元)',
          type: 'bar',
          barMaxWidth: 40,
          data: [
            {
              value: Number(impact.light.toFixed(2)),
              itemStyle: { color: palette.warning },
            },
            {
              value: Number(impact.middle.toFixed(2)),
              itemStyle: { color: palette.primary },
            },
            {
              value: Number(impact.heavy.toFixed(2)),
              itemStyle: { color: palette.up },
            },
          ],
        },
      ],
    };
  }
  const summary = monitoringSummary.value;
  const warning = numberValue(summary.warningCount ?? summary.warnCount);
  const approval = numberValue(summary.approvalCount ?? summary.approveCount);
  const violation = numberValue(summary.violationCount ?? summary.foulCount);
  const total = numberValue(summary.totalCount);
  const normal =
    summary.normalCount !== undefined && summary.normalCount !== null
      ? numberValue(summary.normalCount)
      : Math.max(0, total - warning - approval - violation);
  return {
    tooltip: { trigger: 'axis' },
    legend: { top: 0, data: ['监测点数量'] },
    grid: { left: 48, right: 20, top: 38, bottom: 28 },
    xAxis: { type: 'category', data: ['正常', '预警', '审批', '违规'] },
    yAxis: { type: 'value', name: '监测点' },
    series: [
      {
        name: '监测点数量',
        type: 'bar',
        barMaxWidth: 40,
        data: [
          { value: normal, itemStyle: { color: palette.down } },
          { value: warning, itemStyle: { color: palette.warning } },
          { value: approval, itemStyle: { color: palette.primary } },
          { value: violation, itemStyle: { color: palette.up } },
        ],
      },
    ],
  };
});

const leftEmptyText = computed(() =>
  canPerformance.value ? '暂无近 30 交易日净值数据' : '当前规格未启用绩效分析切片',
);
const rightEmptyText = computed(() => {
  if (rightChartMode.value === 'stress') {
    return canStress.value ? '暂无压测冲击结果' : '当前规格未启用压力测试切片';
  }
  return canMonitoring.value ? '暂无监控预警分布数据' : '当前规格未启用风险监控切片';
});

const rightChartTitle = computed(() =>
  rightChartMode.value === 'stress' && canStress.value
    ? '压测轻中重度冲击对比'
    : '风险监控预警级别分布',
);

const rightChartDescription = computed(() => {
  if (rightChartMode.value === 'stress' && canStress.value) {
    return stressImpact.value.portfolioCount > 0
      ? `最新任务 ${latestStressTask.value?.taskId ?? '--'} · ${stressImpact.value.portfolioCount} 只组合 · 单位：万元`
      : '暂无压测结果数据';
  }
  return `平台日 ${bizDate.value || '--'} · 正常/预警/审批/违规监测点分布`;
});

const latestPerformancePoint = computed(() => {
  const data = performanceSeries.value;
  if (data.nav.length === 0) {
    return null;
  }
  const first = data.nav[0];
  const last = data.nav[data.nav.length - 1];
  const cumulative = first > 0 ? ((last / first - 1) * 100).toFixed(2) : '0.00';
  return { nav: last.toFixed(4), cumulative };
});

const builtInWidgetCards = computed<DashboardWidgetCard[]>(() => {
  const cards: DashboardWidgetCard[] = [];
  const dq = dqSummary.value;
  if (isModuleEnabled('platform-core')) {
    cards.push({
      id: 'dq-health',
      title: '数据质量健康度',
      description: dqRun.value?.bizDate
        ? `最近巡检 ${dqRun.value.bizDate} · ${dq.failedRules} 条规则异常`
        : '尚未执行数据质量巡检',
      route: '/monitoring/overview',
      moduleId: 'platform-core',
      order: 5,
      metric: `${dq.health.toFixed(1)}%`,
      metricLabel: dq.hasRun
        ? `${dq.passedRules}/${dq.totalRules} 条规则通过`
        : '等待首次巡检',
      tone: dq.failedRules > 0 ? 'danger' : dq.hasRun ? 'success' : 'primary',
    });
  }
  if (isModuleEnabled('monitoring')) {
    const alerts = monitoringAlerts.value;
    cards.push({
      id: 'monitoring-overview',
      title: '风险监控概览',
      description: `预警 ${alerts.warning} · 审批 ${alerts.approval} · 违规 ${alerts.violation}`,
      route: '/monitoring/overview',
      moduleId: 'monitoring',
      order: 10,
      metric: String(alerts.total),
      metricLabel: '当日预警/超限监测点',
      tone: alerts.total > 0 ? 'warning' : 'success',
    });
  }
  if (isModuleEnabled('fivelevel')) {
    cards.push({
      id: 'fivelevel-summary',
      title: '五级分类汇总',
      description: `共 ${fiveLevelClassifications.value.length || fiveLevelTotal.value} 笔分类记录`,
      route: '/fivelevel/workbench',
      moduleId: 'fivelevel',
      order: 20,
      metric: `${fiveLevelAttentionRatio.value.toFixed(1)}%`,
      metricLabel: `关注及以下 ${fiveLevelAttentionCount.value} 笔`,
      tone: fiveLevelAttentionRatio.value > 0 ? 'warning' : 'success',
    });
  }
  if (isModuleEnabled('threelist')) {
    cards.push({
      id: 'threelist-summary',
      title: '三单汇总',
      description: '风险客户与债项敞口汇总跟踪',
      route: '/threelist/overview',
      moduleId: 'threelist',
      order: 30,
      metric: String(threeListTotal.value),
      metricLabel: '汇总记录数',
      tone: threeListTotal.value > 0 ? 'primary' : 'success',
    });
  }
  if (isModuleEnabled('performance')) {
    const latest = latestPerformancePoint.value;
    cards.push({
      id: 'performance-summary',
      title: '绩效概览',
      description: representativePortId.value
        ? `代表组合 ${representativePortId.value}`
        : '暂无代表组合样本',
      route: '/performance/winrate',
      moduleId: 'performance',
      order: 25,
      metric: latest ? latest.nav : '--',
      metricLabel: latest ? `区间累计收益 ${latest.cumulative}%` : '代表组合最新净值',
      tone: 'primary',
    });
  }
  if (isModuleEnabled('stresstest')) {
    const impact = stressImpact.value;
    cards.push({
      id: 'stresstest-summary',
      title: '压测概览',
      description: latestStressTask.value
        ? `最近任务 ${latestStressTask.value.taskId}`
        : '暂无压测任务记录',
      route: '/stresstest/results',
      moduleId: 'stresstest',
      order: 35,
      metric: latestStressTask.value ? String(latestStressTask.value.status ?? '--') : '--',
      metricLabel:
        impact.portfolioCount > 0
          ? `重度冲击 ${impact.heavy.toFixed(2)} 万元 · ${impact.portfolioCount} 只组合`
          : '最近压测状态',
      tone: impact.heavy > 0 ? 'warning' : 'primary',
    });
  }
  return cards;
});

const extensionWidgetCards = computed<DashboardWidgetCard[]>(() =>
  getDashboardWidgets()
    .filter(
      (widget) =>
        !widget.moduleId ||
        enabledModuleIds.value.size === 0 ||
        isModuleEnabled(widget.moduleId),
    )
    .map((widget) => ({
      id: widget.id,
      title: widget.title,
      description: widget.description || '客户扩展看板',
      route: widget.route || '/home',
      moduleId: widget.moduleId,
      order: widget.order ?? 50,
      metric: 'EXT',
      metricLabel: widget.moduleId || 'extension',
      tone: 'primary' as WidgetTone,
    })),
);

const dashboardWidgetCards = computed<DashboardWidgetCard[]>(() =>
  [...builtInWidgetCards.value, ...extensionWidgetCards.value].sort(
    (a, b) => a.order - b.order,
  ),
);

const quickLinks = computed(() =>
  portalMenuGroups.value.flatMap((group) =>
    group.children.map((leaf) => ({ ...leaf, group: group.title })),
  ),
);

function toneTagClass(tone: WidgetTone | undefined): string {
  if (tone === 'success') {
    return 'portal-tag--success';
  }
  if (tone === 'warning') {
    return 'portal-tag--warning';
  }
  if (tone === 'danger') {
    return 'portal-tag--danger';
  }
  return '';
}

function openPath(path: string): void {
  void router.push(path);
}

onMounted(() => {
  void loadDashboard();
});
</script>

<template>
  <div class="home-dashboard" data-testid="home-page">
    <header class="home-hero">
      <div>
        <h2 class="home-hero__title">欢迎回来，{{ displayName }}</h2>
        <p class="home-hero__desc">
          机构级风控绩效总览驾驶舱 · 平台日
          <strong class="fin-tabular-nums">{{ bizDate || '--' }}</strong>
          · 已启用 <strong class="fin-tabular-nums">{{ enabledModules.length }}</strong> 个能力切片
        </p>
      </div>
      <div class="home-hero__actions">
        <span class="portal-tag" :class="user?.admin ? 'portal-tag--success' : ''">
          {{ roleText }}
        </span>
        <button
          type="button"
          class="portal-button portal-button--small"
          data-testid="home-refresh"
          :disabled="loading"
          @click="loadDashboard"
        >
          {{ loading ? '刷新中…' : '刷新数据' }}
        </button>
      </div>
    </header>

    <section class="home-section" data-testid="home-kpi-section">
      <KpiMetricStrip
        :items="kpiItems"
        :loading="loading"
        :active-key="activeKpi"
        @update:active-key="onKpiActiveChange"
      />
    </section>

    <section class="home-charts" data-testid="home-main-charts">
      <article class="home-panel" data-testid="home-left-chart-panel">
        <header class="home-panel__header">
          <div>
            <h3 class="home-panel__title">近 30 交易日代表组合净值与超额收益</h3>
            <p class="home-panel__desc">
              {{
                representativePortId
                  ? `代表组合：${representativePortId} · 净值与超额收益（%）`
                  : '暂无代表组合数据'
              }}
            </p>
          </div>
          <span class="portal-tag">30D</span>
        </header>
        <FinanceChart
          :option="leftChartOption"
          :height="318"
          :loading="loading"
          :empty-text="leftEmptyText"
        />
      </article>

      <article class="home-panel" data-testid="home-right-chart-panel">
        <header class="home-panel__header">
          <div>
            <h3 class="home-panel__title">{{ rightChartTitle }}</h3>
            <p class="home-panel__desc">{{ rightChartDescription }}</p>
          </div>
          <div v-if="showRightTabs" class="home-panel__tabs">
            <button
              type="button"
              class="home-panel__tab"
              :class="{ 'home-panel__tab--active': rightChartMode === 'monitoring' }"
              data-testid="right-chart-tab-monitoring"
              @click="rightChartMode = 'monitoring'"
            >
              预警分布
            </button>
            <button
              type="button"
              class="home-panel__tab"
              :class="{ 'home-panel__tab--active': rightChartMode === 'stress' }"
              data-testid="right-chart-tab-stress"
              @click="rightChartMode = 'stress'"
            >
              压测冲击
            </button>
          </div>
          <span v-else class="portal-tag">{{ rightChartMode === 'stress' ? 'STRESS' : 'MONITOR' }}</span>
        </header>
        <FinanceChart
          :option="rightChartOption"
          :height="318"
          :loading="loading"
          :empty-text="rightEmptyText"
        />
      </article>
    </section>

    <section class="home-section" data-testid="home-widget-section">
      <header class="home-section__header">
        <div>
          <h3 class="home-section__title">业务切片看板</h3>
          <p class="home-section__desc">
            自动承接已启用能力切片的 DashboardWidgetExt 卡片，点击可直达对应业务页面。
          </p>
        </div>
        <span class="portal-tag">{{ dashboardWidgetCards.length }} 个已启用卡片</span>
      </header>
      <div
        v-if="dashboardWidgetCards.length > 0"
        class="home-widget-grid"
        data-testid="dashboard-widget-grid"
      >
        <button
          v-for="card in dashboardWidgetCards"
          :key="card.id"
          type="button"
          class="home-widget-card"
          :class="[
            `home-widget-card--${card.tone || 'primary'}`,
            { 'home-widget-card--highlight': highlightedWidgetId === card.id },
          ]"
          :data-testid="`dashboard-widget-${card.id}`"
          @click="openPath(card.route)"
        >
          <div class="home-widget-card__head">
            <span class="home-widget-card__title">{{ card.title }}</span>
            <span class="portal-tag" :class="toneTagClass(card.tone)">
              {{ card.moduleId || 'extension' }}
            </span>
          </div>
          <div class="home-widget-card__metric fin-tabular-nums">{{ card.metric || '--' }}</div>
          <div class="home-widget-card__metric-label">{{ card.metricLabel || '' }}</div>
          <p class="home-widget-card__desc">{{ card.description }}</p>
          <div class="home-widget-card__footer">
            <span>进入业务页</span>
            <span aria-hidden="true">→</span>
          </div>
        </button>
      </div>
      <div v-else class="home-empty" data-testid="home-widget-empty">
        当前规格未启用业务切片看板
      </div>
    </section>

    <section v-if="quickLinks.length > 0" class="home-section" data-testid="home-quick-links">
      <header class="home-section__header">
        <div>
          <h3 class="home-section__title">快捷入口</h3>
          <p class="home-section__desc">按权限与能力裁剪后的业务菜单快捷入口。</p>
        </div>
      </header>
      <div class="home-quick-links">
        <button
          v-for="link in quickLinks"
          :key="link.path"
          type="button"
          class="home-quick-link"
          :data-testid="`quick-link-${link.path}`"
          @click="openPath(link.path)"
        >
          <span class="home-quick-link__title">{{ link.title }}</span>
          <span class="home-quick-link__meta">{{ link.group }}</span>
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.home-dashboard {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.home-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 14px 16px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background:
    radial-gradient(circle at 92% 20%, color-mix(in srgb, var(--fin-primary) 12%, transparent), transparent 45%),
    var(--fin-surface);
  box-shadow: var(--fin-shadow-sm);
}

.home-hero__title {
  margin: 0;
  font-size: 18px;
}

.home-hero__desc {
  margin: 5px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.home-hero__desc strong {
  color: var(--fin-text);
  font-variant-numeric: tabular-nums;
}

.home-hero__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.home-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.home-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.home-section__title {
  margin: 0;
  font-size: 14px;
}

.home-section__desc {
  margin: 3px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.home-charts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.home-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
  box-shadow: var(--fin-shadow-sm);
  min-width: 0;
}

.home-panel__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.home-panel__title {
  margin: 0;
  font-size: 14px;
}

.home-panel__desc {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.home-panel__tabs {
  display: inline-flex;
  padding: 2px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface-muted);
  flex-shrink: 0;
}

.home-panel__tab {
  height: 22px;
  padding: 0 8px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: var(--fin-text-secondary);
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
}

.home-panel__tab--active {
  background: var(--fin-surface);
  color: var(--fin-primary);
  font-weight: 600;
  box-shadow: var(--fin-shadow-sm);
}

.home-widget-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.home-widget-card {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 5px;
  padding: 12px 14px;
  border: 1px solid var(--fin-border);
  border-left: 3px solid var(--fin-primary);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
  color: var(--fin-text);
  text-align: left;
  cursor: pointer;
  box-shadow: var(--fin-shadow-sm);
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease,
    transform 0.15s ease;
}

.home-widget-card:hover {
  border-color: var(--fin-primary);
  box-shadow: var(--fin-shadow-md);
  transform: translateY(-1px);
}

.home-widget-card--success {
  border-left-color: var(--fin-success);
}

.home-widget-card--warning {
  border-left-color: var(--fin-warning);
}

.home-widget-card--danger {
  border-left-color: var(--fin-danger);
}

.home-widget-card--highlight {
  border-color: var(--fin-primary);
  background: var(--fin-primary-soft);
}

.home-widget-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.home-widget-card__title {
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.home-widget-card__metric {
  font-size: 22px;
  font-weight: 700;
  line-height: 28px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-feature-settings: 'tnum';
  word-break: break-all;
}

.home-widget-card--success .home-widget-card__metric {
  color: var(--fin-success);
}

.home-widget-card--warning .home-widget-card__metric {
  color: var(--fin-warning);
}

.home-widget-card--danger .home-widget-card__metric {
  color: var(--fin-danger);
}

.home-widget-card__metric-label {
  color: var(--fin-text-secondary);
  font-size: 11px;
  text-align: right;
}

.home-widget-card__desc {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
  line-height: 18px;
  min-height: 18px;
}

.home-widget-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 4px;
  padding-top: 8px;
  border-top: 1px solid var(--fin-border);
  color: var(--fin-primary);
  font-size: 12px;
  font-weight: 600;
}

.home-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 96px;
  border: 1px dashed var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface-muted);
  color: var(--fin-text-disabled);
  font-size: 12px;
}

.home-quick-links {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 8px;
}

.home-quick-link {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  padding: 9px 11px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface);
  color: var(--fin-text);
  cursor: pointer;
  text-align: left;
}

.home-quick-link:hover {
  border-color: var(--fin-primary);
  color: var(--fin-primary);
}

.home-quick-link__title {
  font-size: 12px;
  font-weight: 600;
}

.home-quick-link__meta {
  color: var(--fin-text-secondary);
  font-size: 11px;
}

@media (max-width: 1100px) {
  .home-charts {
    grid-template-columns: 1fr;
  }
}
</style>
