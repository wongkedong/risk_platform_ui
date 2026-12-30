<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import {
  DetailDrawer,
  FinanceChart,
  FinanceTable,
  ImportExportBar,
  KpiMetricStrip,
  QueryFilterBar,
  formatAmount,
  formatPercent,
  useTablePreference,
  type FinanceChartOption,
  type FinanceTableColumn,
  type KpiMetricItem,
} from '@risk-platform/shared-ui';
import {
  describeError,
  fetchStressAssets,
  fetchStressExplain,
  fetchStressPortfolios,
  formatDecimal,
  simulateRiskFactor,
  submitStressExport,
  type RiskFactorCalcInput,
  type RiskFactorCalcResult,
  type StressAssetView,
  type StressExplainResult,
  type StressPortfolioView,
} from '../../api/stresstestApi';

type ResultTab = 'analysis' | 'factor';

const route = useRoute();
const initialTestId =
  typeof route.query.testId === 'string' && route.query.testId.trim()
    ? route.query.testId.trim()
    : 'ST_DEMO_HIST_001';

const portfolioPreference = useTablePreference('stresstest-result-portfolios');
const assetPreference = useTablePreference('stresstest-result-assets');

const activeTab = ref<ResultTab>('analysis');
const testId = ref(initialTestId);
const loading = ref(false);
const error = ref<string | null>(null);
const selectionNotice = ref<string | null>(null);

const portfolios = ref<StressPortfolioView[]>([]);
const summary = ref<Record<string, unknown>>({});
const selectedPortId = ref('');
const assetLoading = ref(false);
const assetError = ref<string | null>(null);
const assets = ref<StressAssetView[]>([]);
const assetPage = ref(1);
const assetPageSize = ref(20);
const assetTotal = ref(0);

const explainVisible = ref(false);
const explainLoading = ref(false);
const explainError = ref<string | null>(null);
const explainData = ref<StressExplainResult | null>(null);
const explainPortId = ref('');
const explainIndId = ref('NET_VALUE_FALL_AMT');

const factorForm = reactive({
  portId: 'DEMO_PTL_001',
  bizDate: '2026-12-30',
  factorType: 'RATE',
  baseNav: '1000000',
  modifiedDuration: '4',
  shock: '50',
});
const factorLoading = ref(false);
const factorError = ref<string | null>(null);
const factorResult = ref<RiskFactorCalcResult | null>(null);

const factorTypes = [
  { value: 'RATE', label: '利率平行冲击' },
  { value: 'CREDIT_SPREAD', label: '信用利差扩大' },
  { value: 'EQUITY', label: '权益净值回撤' },
  { value: 'LIQUIDITY', label: '流动性赎回冲击' },
];

const factorShockUnit = computed(() =>
  factorForm.factorType === 'EQUITY' || factorForm.factorType === 'LIQUIDITY' ? '%' : 'bp',
);

const portfolioChartOption = computed<FinanceChartOption>(() => ({
  tooltip: { trigger: 'axis' },
  legend: { data: ['轻度冲击损益', '轻度净值变动率'] },
  grid: { left: 70, right: 24, top: 40, bottom: 36 },
  xAxis: {
    type: 'category',
    data: portfolios.value.map((item) => String(item.portId ?? '')),
  },
  yAxis: [
    { type: 'value', name: '损益' },
    { type: 'value', name: '净值变动率' },
  ],
  series: [
    {
      name: '轻度冲击损益',
      type: 'bar',
      data: portfolios.value.map((item) => Number(item.nvFallAmtLight ?? 0)),
    },
    {
      name: '轻度净值变动率',
      type: 'line',
      yAxisIndex: 1,
      data: portfolios.value.map((item) => Number(item.netValueFallLight ?? 0)),
    },
  ],
}));

const portfolioColumns: FinanceTableColumn<StressPortfolioView>[] = [
  { key: 'portId', title: '组合代码', width: 150, fixed: 'left', sortable: true },
  { key: 'portfolioName', title: '组合名称', width: 190 },
  { key: 'managerName', title: '投资经理', width: 120 },
  {
    key: 'netAsset',
    title: '净资产',
    width: 150,
    align: 'right',
    formatter: (value: unknown) => formatAmount(value as string | number, { precision: 2 }),
  },
  {
    key: 'nvFallAmtLight',
    title: '轻度冲击损益',
    width: 150,
    align: 'right',
    formatter: (value: unknown) => formatAmount(value as string | number, { precision: 2 }),
  },
  {
    key: 'netValueFallLight',
    title: '净值变动率',
    width: 120,
    align: 'right',
    formatter: (value: unknown) =>
      formatPercent(value as string | number, { precision: 4, fromRatio: true }),
  },
  {
    key: 'pressNvLight',
    title: '加压后净值',
    width: 130,
    align: 'right',
    formatter: (value: unknown) => formatAmount(value as string | number, { precision: 2 }),
  },
  {
    key: 'avgRemainDuraionCth',
    title: '平均剩余久期',
    width: 130,
    align: 'right',
    formatter: (value: unknown) => formatDecimal(value, 4),
  },
  { key: 'actions', title: '操作', width: 150, fixed: 'right', sortable: false },
];

const assetColumns: FinanceTableColumn<StressAssetView>[] = [
  { key: 'secId', title: '资产代码', width: 170, fixed: 'left', sortable: true },
  { key: 'code', title: '资产分类', width: 100 },
  { key: 'mdate', title: '到期日', width: 120 },
  { key: 'stObjType', title: '压测对象分类', width: 130 },
  { key: 'ouponSpecies', title: '债券品种', width: 120 },
  {
    key: 'fullMv',
    title: '市值',
    width: 140,
    align: 'right',
    formatter: (value: unknown) => formatAmount(value as string | number, { precision: 2 }),
  },
  {
    key: 'mDuration',
    title: '修正久期',
    width: 110,
    align: 'right',
    formatter: (value: unknown) => formatDecimal(value, 4),
  },
  {
    key: 'nvFallAmtLight',
    title: '轻度冲击损益',
    width: 150,
    align: 'right',
    formatter: (value: unknown) => formatAmount(value as string | number, { precision: 2 }),
  },
  {
    key: 'netValueFallLight',
    title: '净值变动率',
    width: 120,
    align: 'right',
    formatter: (value: unknown) =>
      formatPercent(value as string | number, { precision: 4, fromRatio: true }),
  },
];

interface TierComputation {
  key: 'light' | 'moderate' | 'heavy';
  label: string;
  pnlTotal: string;
  rateAvg: string;
  coveredCount: number;
  available: boolean;
  tone: 'primary' | 'warning' | 'danger';
  testid: string;
}

const tierFieldCandidates: Array<{
  key: TierComputation['key'];
  label: string;
  tone: TierComputation['tone'];
  testid: string;
  pnlKeys: string[];
  rateKeys: string[];
}> = [
  {
    key: 'light',
    label: '轻度冲击',
    tone: 'primary',
    testid: 'stress-tier-light',
    pnlKeys: ['nvFallAmtLight'],
    rateKeys: ['netValueFallLight'],
  },
  {
    key: 'moderate',
    label: '中度冲击',
    tone: 'warning',
    testid: 'stress-tier-moderate',
    pnlKeys: ['nvFallAmtModerate', 'nvFallAmtMiddle', 'nvFallAmtMedium'],
    rateKeys: ['netValueFallModerate', 'netValueFallMiddle', 'netValueFallMedium'],
  },
  {
    key: 'heavy',
    label: '重度冲击',
    tone: 'danger',
    testid: 'stress-tier-heavy',
    pnlKeys: ['nvFallAmtHeavy', 'nvFallAmtSerious'],
    rateKeys: ['netValueFallHeavy', 'netValueFallSerious'],
  },
];

function readNumericField(row: StressPortfolioView, keys: string[]): number | null {
  for (const key of keys) {
    const raw = row[key];
    if (raw === null || raw === undefined || raw === '') {
      continue;
    }
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

const tierComparisons = computed<TierComputation[]>(() =>
  tierFieldCandidates.map((tier) => {
    let pnlSum = 0;
    let rateSum = 0;
    let pnlCount = 0;
    let rateCount = 0;
    for (const row of portfolios.value) {
      const pnl = readNumericField(row, tier.pnlKeys);
      if (pnl !== null) {
        pnlSum += pnl;
        pnlCount += 1;
      }
      const rate = readNumericField(row, tier.rateKeys);
      if (rate !== null) {
        rateSum += rate;
        rateCount += 1;
      }
    }
    const available = pnlCount > 0 || rateCount > 0;
    return {
      key: tier.key,
      label: tier.label,
      pnlTotal: pnlCount > 0 ? formatAmount(pnlSum, { precision: 2 }) : '-',
      rateAvg:
        rateCount > 0
          ? formatPercent(rateSum / rateCount, { precision: 4, fromRatio: true })
          : '-',
      coveredCount: Math.max(pnlCount, rateCount),
      available,
      tone: tier.tone,
      testid: tier.testid,
    };
  }),
);

const summaryKpiItems = computed<KpiMetricItem[]>(() => [
  {
    key: 'portfolioCount',
    title: '组合数量',
    value: String(summary.value.portfolioCount ?? portfolios.value.length),
    unit: '只',
    tone: 'primary',
  },
  {
    key: 'totalNetAsset',
    title: '合计净资产',
    value: formatAmount(summary.value.totalNetAsset as string | number, { precision: 2 }),
  },
  {
    key: 'totalPnl',
    title: '合计轻度损益',
    value: formatAmount(summary.value.totalPnl as string | number, { precision: 2 }),
    tone: 'up',
  },
  {
    key: 'worstPortId',
    title: '最差冲击组合',
    value: String(summary.value.worstPortId ?? '-'),
    tone: 'warning',
  },
]);

const calcProcSteps = computed<string[]>(() => splitCalcSteps(explainData.value?.calcProc ?? ''));

function splitCalcSteps(text: string): string[] {
  return String(text ?? '')
    .split(/;\s*|\r?\n/)
    .map((step) => step.trim())
    .filter((step) => step.length > 0);
}

interface HighlightToken {
  text: string;
  accent: boolean;
}

function tokenizeStep(step: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  const pattern = /(-?\d+(?:\.\d+)?%?|ΔP|Δy|D_mod|NAV|shockBp|shockedNav)/g;
  let lastIndex = 0;
  for (const match of step.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      tokens.push({ text: step.slice(lastIndex, index), accent: false });
    }
    tokens.push({ text: match[0], accent: true });
    lastIndex = index + match[0].length;
  }
  if (lastIndex < step.length) {
    tokens.push({ text: step.slice(lastIndex), accent: false });
  }
  return tokens;
}

async function loadAssets(portId: string, page = 1): Promise<void> {
  if (!testId.value.trim() || !portId) {
    assets.value = [];
    assetTotal.value = 0;
    return;
  }
  assetLoading.value = true;
  assetError.value = null;
  try {
    const result = await fetchStressAssets(testId.value.trim(), {
      portId,
      page,
      pageSize: assetPageSize.value,
    });
    assets.value = result.items;
    assetTotal.value = result.total;
    assetPage.value = page;
    selectedPortId.value = portId;
  } catch (err) {
    assets.value = [];
    assetTotal.value = 0;
    assetError.value = describeError(err).message;
  } finally {
    assetLoading.value = false;
  }
}

async function loadPortfolios(): Promise<void> {
  error.value = null;
  selectionNotice.value = null;
  if (!testId.value.trim()) {
    error.value = '压测任务编号 testId 不能为空';
    return;
  }
  loading.value = true;
  try {
    const response = await fetchStressPortfolios(testId.value.trim());
    portfolios.value = response.items;
    summary.value = response.summary ?? {};
    const existing = response.items.find((item) => item.portId === selectedPortId.value);
    const targetPortId = existing?.portId ?? response.items[0]?.portId ?? '';
    if (targetPortId) {
      await loadAssets(targetPortId, 1);
    } else {
      selectedPortId.value = '';
      assets.value = [];
      assetTotal.value = 0;
    }
  } catch (err) {
    portfolios.value = [];
    summary.value = {};
    assets.value = [];
    assetTotal.value = 0;
    error.value = describeError(err).message;
  } finally {
    loading.value = false;
  }
}

function onSearch(): void {
  void loadPortfolios();
}

function onReset(): void {
  testId.value = 'ST_DEMO_HIST_001';
  selectedPortId.value = '';
  assetPage.value = 1;
  void loadPortfolios();
}

function switchTab(tab: ResultTab): void {
  activeTab.value = tab;
}

async function openExplain(
  portId: string,
  indId: string,
  fallbackPortId?: string,
): Promise<void> {
  explainVisible.value = true;
  explainLoading.value = true;
  explainError.value = null;
  explainData.value = null;
  explainPortId.value = portId || fallbackPortId || '';
  explainIndId.value = indId;
  try {
    explainData.value = await fetchStressExplain(testId.value.trim(), {
      portId: explainPortId.value,
      indId,
    });
  } catch (err) {
    explainError.value = describeError(err).message;
  } finally {
    explainLoading.value = false;
  }
}

function formatMetricValue(value: unknown, precision = 2): string {
  return formatAmount(value as string | number, { precision });
}

function onPortfolioRowClick(row: StressPortfolioView): void {
  selectionNotice.value = `已选择组合：${row.portId}`;
}

function goAssetPage(next: number): void {
  if (!selectedPortId.value) {
    return;
  }
  const maxPage = Math.max(1, Math.ceil(assetTotal.value / assetPageSize.value));
  const target = Math.min(Math.max(1, next), maxPage);
  if (target === assetPage.value) {
    return;
  }
  void loadAssets(selectedPortId.value, target);
}

function buildFactorPayload(): RiskFactorCalcInput {
  const shockText = String(factorForm.shock ?? '').trim();
  const payload: RiskFactorCalcInput = {
    portId: factorForm.portId.trim(),
    bizDate: factorForm.bizDate || undefined,
    factorType: factorForm.factorType,
    baseNav: factorForm.baseNav.trim() || undefined,
    modifiedDuration: factorForm.modifiedDuration.trim() || undefined,
  };
  if (factorForm.factorType === 'EQUITY' || factorForm.factorType === 'LIQUIDITY') {
    payload.shockPct = shockText;
  } else {
    payload.shockBp = shockText;
  }
  return payload;
}

async function submitFactorCalc(): Promise<void> {
  factorError.value = null;
  factorResult.value = null;
  if (!factorForm.portId.trim()) {
    factorError.value = '组合代码不能为空';
    return;
  }
  const shockText = String(factorForm.shock ?? '').trim();
  if (!shockText || !Number.isFinite(Number(shockText))) {
    factorError.value = '冲击参数必须为数字';
    return;
  }
  factorLoading.value = true;
  try {
    factorResult.value = await simulateRiskFactor(buildFactorPayload());
  } catch (err) {
    factorError.value = describeError(err).message;
  } finally {
    factorLoading.value = false;
  }
}

function exportHandler(): Promise<Record<string, unknown>> {
  return submitStressExport(testId.value.trim(), {
    fileType: 'CSV',
    exportName: '压测结果明细导出',
  });
}

onMounted(() => {
  void loadPortfolios();
});
</script>

<template>
  <section class="st-result-page" data-testid="stresstest-result-page">
    <header class="st-page__header">
      <div>
        <h2 class="st-page__title">压测结果分析</h2>
        <p class="st-page__subtitle">
          组合级汇总与柱状对比、资产级穿透下钻、CALC_PROC 计算过程钻取、敏感度试算与异步导出
        </p>
      </div>
    </header>

    <div class="st-tabs">
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'analysis' }"
        data-testid="tab-stress-results"
        @click="switchTab('analysis')"
      >
        结果分析
      </button>
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'factor' }"
        data-testid="tab-factor-calc"
        @click="switchTab('factor')"
      >
        riskfactorcalc 敏感度试算
      </button>
    </div>

    <div
      v-show="activeTab === 'analysis'"
      class="st-panel"
      data-testid="stress-result-analysis-panel"
    >
      <QueryFilterBar
        title="压测结果筛选"
        :loading="loading"
        :active-count="testId.trim() ? 1 : 0"
        @search="onSearch"
        @reset="onReset"
      >
        <label class="st-filter-field">
          <span>压测任务编号 testId</span>
          <input
            v-model="testId"
            class="portal-input st-filter-input"
            type="text"
            data-testid="result-test-id"
            @keyup.enter="onSearch"
          />
        </label>
        <template #toolbar>
          <ImportExportBar
            :can-import="false"
            :show-template="false"
            export-label="异步导出结果"
            export-title="压测结果明细导出"
            :export-handler="exportHandler"
          />
        </template>
      </QueryFilterBar>

      <div v-if="error" class="portal-alert portal-alert--error" data-testid="result-error">
        {{ error }}
      </div>
      <div v-if="selectionNotice" class="portal-alert portal-alert--success" data-testid="result-selection-notice">
        {{ selectionNotice }}
      </div>

      <div data-testid="stress-result-summary">
        <KpiMetricStrip
          class="st-summary-kpi"
          :items="summaryKpiItems"
          :loading="loading"
          :selectable="false"
        />
      </div>

      <div class="st-tier-grid" data-testid="stress-tier-comparison">
        <article
          v-for="tier in tierComparisons"
          :key="tier.key"
          class="st-tier-card"
          :class="[
            `st-tier-card--${tier.tone}`,
            { 'st-tier-card--empty': !tier.available },
          ]"
          :data-testid="tier.testid"
          :data-available="tier.available ? 'true' : 'false'"
        >
          <header class="st-tier-card__header">
            <span class="st-tier-card__label">{{ tier.label }}冲击</span>
            <span class="st-tier-card__count fin-tabular-nums">
              覆盖 {{ tier.coveredCount }} 只组合
            </span>
          </header>
          <div class="st-tier-card__metrics">
            <div class="st-tier-card__metric">
              <span class="st-tier-card__metric-label">合计损益</span>
              <strong class="st-tier-card__metric-value fin-tabular-nums">{{ tier.pnlTotal }}</strong>
            </div>
            <div class="st-tier-card__metric">
              <span class="st-tier-card__metric-label">平均净值变动率</span>
              <strong class="st-tier-card__metric-value fin-tabular-nums">{{ tier.rateAvg }}</strong>
            </div>
          </div>
        </article>
      </div>

      <div class="st-chart-card" data-testid="stress-result-chart">
        <div class="st-card-title">组合级冲击对比（轻度 / 中度 / 重度）</div>
        <FinanceChart :option="portfolioChartOption" :height="260" :loading="loading" />
      </div>

      <div data-testid="stress-portfolio-table">
        <FinanceTable
          :columns="portfolioColumns"
          :data="portfolios"
          row-key="portId"
          table-id="stresstest-result-portfolios"
          :loading="loading"
          :height="280"
          :preference-loader="portfolioPreference.preferenceLoader"
          :preference-saver="portfolioPreference.preferenceSaver"
          @row-click="onPortfolioRowClick"
        >
          <template #cell-netAsset="{ row }">
            <button
              type="button"
              class="st-link-button"
              :data-testid="`open-calc-proc-${row.portId}-netAsset`"
              @click.stop="openExplain(row.portId, 'NET_ASSET')"
            >
              {{ formatMetricValue(row.netAsset) }}
            </button>
          </template>
          <template #cell-nvFallAmtLight="{ row }">
            <button
              type="button"
              class="st-link-button"
              :data-testid="`open-calc-proc-${row.portId}`"
              @click.stop="openExplain(row.portId, 'NET_VALUE_FALL_AMT')"
            >
              {{ formatAmount(row.nvFallAmtLight, { precision: 2 }) }}
            </button>
          </template>
          <template #cell-netValueFallLight="{ row }">
            <button
              type="button"
              class="st-link-button"
              :data-testid="`open-calc-proc-${row.portId}-netValueFallLight`"
              @click.stop="openExplain(row.portId, 'NET_VALUE_FALL_RATE')"
            >
              {{ formatPercent(row.netValueFallLight, { precision: 4, fromRatio: true }) }}
            </button>
          </template>
          <template #cell-pressNvLight="{ row }">
            <button
              type="button"
              class="st-link-button"
              :data-testid="`open-calc-proc-${row.portId}-pressNvLight`"
              @click.stop="openExplain(row.portId, 'PRESS_NV')"
            >
              {{ formatAmount(row.pressNvLight, { precision: 2 }) }}
            </button>
          </template>
          <template #cell-avgRemainDuraionCth="{ row }">
            <button
              type="button"
              class="st-link-button"
              :data-testid="`open-calc-proc-${row.portId}-avgRemainDuraionCth`"
              @click.stop="openExplain(row.portId, 'AVG_REMAIN_DURATION')"
            >
              {{ formatDecimal(row.avgRemainDuraionCth, 4) }}
            </button>
          </template>
          <template #cell-actions="{ row }">
            <button
              type="button"
              class="portal-button portal-button--small"
              :data-testid="`view-assets-${row.portId}`"
              @click.stop="loadAssets(row.portId, 1)"
            >
              资产穿透
            </button>
          </template>
        </FinanceTable>
      </div>

      <div class="st-section-header">
        <div class="st-card-title">
          资产级穿透明细{{ selectedPortId ? `：${selectedPortId}` : '' }}
        </div>
        <div class="st-pager__actions">
          <button
            type="button"
            class="portal-button portal-button--small"
            :disabled="assetPage <= 1 || assetLoading"
            data-testid="asset-prev-page"
            @click="goAssetPage(assetPage - 1)"
          >
            上一页
          </button>
          <button
            type="button"
            class="portal-button portal-button--small"
            :disabled="assetPage * assetPageSize >= assetTotal || assetLoading"
            data-testid="asset-next-page"
            @click="goAssetPage(assetPage + 1)"
          >
            下一页
          </button>
        </div>
      </div>
      <div v-if="assetError" class="portal-alert portal-alert--error" data-testid="asset-error">
        {{ assetError }}
      </div>
      <div data-testid="stress-asset-table">
        <FinanceTable
          :columns="assetColumns"
          :data="assets"
          row-key="secId"
          table-id="stresstest-result-assets"
          :loading="assetLoading"
          :height="300"
          :preference-loader="assetPreference.preferenceLoader"
          :preference-saver="assetPreference.preferenceSaver"
        >
          <template #cell-fullMv="{ row }">
            <button
              type="button"
              class="st-link-button"
              :data-testid="`open-asset-calc-proc-${row.secId}-fullMv`"
              @click.stop="openExplain(row.portId, 'FULL_MV', selectedPortId)"
            >
              {{ formatMetricValue(row.fullMv) }}
            </button>
          </template>
          <template #cell-mDuration="{ row }">
            <button
              type="button"
              class="st-link-button"
              :data-testid="`open-asset-calc-proc-${row.secId}-mDuration`"
              @click.stop="openExplain(row.portId, 'MODIFIED_DURATION', selectedPortId)"
            >
              {{ formatDecimal(row.mDuration, 4) }}
            </button>
          </template>
          <template #cell-nvFallAmtLight="{ row }">
            <button
              type="button"
              class="st-link-button"
              :data-testid="`open-asset-calc-proc-${row.secId}-nvFallAmtLight`"
              @click.stop="openExplain(row.portId, 'NET_VALUE_FALL_AMT', selectedPortId)"
            >
              {{ formatAmount(row.nvFallAmtLight, { precision: 2 }) }}
            </button>
          </template>
          <template #cell-netValueFallLight="{ row }">
            <button
              type="button"
              class="st-link-button"
              :data-testid="`open-asset-calc-proc-${row.secId}-netValueFallLight`"
              @click.stop="openExplain(row.portId, 'NET_VALUE_FALL_RATE', selectedPortId)"
            >
              {{ formatPercent(row.netValueFallLight, { precision: 4, fromRatio: true }) }}
            </button>
          </template>
        </FinanceTable>
      </div>
      <div class="st-pager" data-testid="asset-pager">
        <span>共 {{ assetTotal }} 条资产，第 {{ assetPage }} 页</span>
      </div>
    </div>

    <div v-show="activeTab === 'factor'" class="st-panel" data-testid="stress-factor-calc-panel">
      <div class="st-chart-card">
        <div class="st-card-title">riskfactorcalc 敏感度即时试算（BigDecimal 精确计算，不落盘）</div>
        <div class="st-form-grid">
          <label class="st-filter-field">
            <span>组合代码</span>
            <input
              v-model="factorForm.portId"
              class="portal-input"
              type="text"
              data-testid="factor-port-id"
            />
          </label>
          <label class="st-filter-field">
            <span>业务日期</span>
            <input
              v-model="factorForm.bizDate"
              class="portal-input"
              type="date"
              data-testid="factor-biz-date"
            />
          </label>
          <label class="st-filter-field">
            <span>因子类型</span>
            <select
              v-model="factorForm.factorType"
              class="portal-input"
              data-testid="factor-type"
            >
              <option v-for="item in factorTypes" :key="item.value" :value="item.value">
                {{ item.label }}（{{ item.value }}）
              </option>
            </select>
          </label>
          <label class="st-filter-field">
            <span>基础净值</span>
            <input
              v-model="factorForm.baseNav"
              class="portal-input"
              type="text"
              data-testid="factor-base-nav"
            />
          </label>
          <label class="st-filter-field">
            <span>修正久期</span>
            <input
              v-model="factorForm.modifiedDuration"
              class="portal-input"
              type="text"
              data-testid="factor-modified-duration"
            />
          </label>
          <label class="st-filter-field">
            <span>冲击幅度（{{ factorShockUnit }}）</span>
            <input
              v-model="factorForm.shock"
              class="portal-input"
              type="number"
              data-testid="factor-shock"
            />
          </label>
        </div>
        <div class="st-form-actions">
          <button
            type="button"
            class="portal-button portal-button--primary portal-button--small"
            :disabled="factorLoading"
            data-testid="factor-simulate-button"
            @click="submitFactorCalc"
          >
            {{ factorLoading ? '试算中…' : '立即试算' }}
          </button>
        </div>
      </div>

      <div v-if="factorError" class="portal-alert portal-alert--error" data-testid="factor-error">
        {{ factorError }}
      </div>

      <div v-if="factorResult" class="st-factor-result" data-testid="factor-result">
        <div class="st-summary-grid">
          <article class="st-summary-card" data-testid="factor-base-nav-result">
            <span class="st-summary-card__label">基础净值</span>
            <strong class="st-summary-card__value">{{ formatDecimal(factorResult.baseNav, 6) }}</strong>
          </article>
          <article class="st-summary-card" data-testid="factor-pnl">
            <span class="st-summary-card__label">预计损益（pnl）</span>
            <strong class="st-summary-card__value">{{ formatDecimal(factorResult.pnl, 6) }}</strong>
          </article>
          <article class="st-summary-card" data-testid="factor-shocked-nav">
            <span class="st-summary-card__label">冲击后净值</span>
            <strong class="st-summary-card__value">{{ formatDecimal(factorResult.shockedNav, 6) }}</strong>
          </article>
          <article class="st-summary-card" data-testid="factor-drawdown">
            <span class="st-summary-card__label">净值变动率（%）</span>
            <strong class="st-summary-card__value">{{ formatDecimal(factorResult.drawdownPct, 6) }}</strong>
          </article>
        </div>
        <div class="st-calc-proc" data-testid="factor-calc-proc">
          {{ factorResult.calcProc || '暂无计算过程' }}
        </div>
      </div>
    </div>

    <div v-if="explainVisible" data-testid="calc-proc-drawer">
      <DetailDrawer
        :model-value="explainVisible"
        title="CALC_PROC 计算公式"
        :entity-id="`${explainPortId} / ${explainIndId}`"
        subtitle="公式与代入数值逐步拆解（等宽代码高亮）"
        status="可解释"
        status-type="primary"
        :width="780"
        @update:model-value="explainVisible = $event"
      >
        <template #header-extra>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-calc-proc"
            @click="explainVisible = false"
          >
            关闭
          </button>
        </template>
        <div v-if="explainError" class="portal-alert portal-alert--error" data-testid="calc-proc-error">
          {{ explainError }}
        </div>
        <div v-if="explainLoading" class="portal-muted" data-testid="calc-proc-loading">
          加载计算过程…
        </div>
        <template v-else>
          <section class="st-calc-section" data-testid="calc-proc-content">
            <h4 class="st-calc-section__title">公式原文</h4>
            <pre class="st-calc-proc st-calc-proc--formula">{{ explainData?.calcProc || '暂无计算过程' }}</pre>
            <ol v-if="calcProcSteps.length > 0" class="st-calc-steps" data-testid="calc-proc-steps">
              <li v-for="(step, index) in calcProcSteps" :key="`step-${index}`" class="st-calc-step">
                <span class="st-calc-step__index fin-tabular-nums">{{ index + 1 }}</span>
                <code class="st-calc-step__code">
                  <span
                    v-for="(token, tokenIndex) in tokenizeStep(step)"
                    :key="`token-${index}-${tokenIndex}`"
                    :class="{ 'st-calc-token--accent': token.accent }"
                  >{{ token.text }}</span>
                </code>
              </li>
            </ol>
          </section>
          <div class="st-explain-list" data-testid="calc-proc-items">
            <article
              v-for="(item, index) in explainData?.items ?? []"
              :key="`${item.level ?? ''}-${item.indId ?? ''}-${index}`"
              class="st-explain-item"
            >
              <div class="st-explain-item__header">
                <strong>{{ item.level ?? '-' }} · {{ item.indId ?? '-' }}</strong>
                <span class="fin-tabular-nums">{{ formatDecimal(item.indValue, 6) }}</span>
              </div>
              <div class="st-explain-item__proc">
                <code
                  v-for="(step, stepIndex) in splitCalcSteps(item.calcProc ?? '')"
                  :key="`item-${index}-step-${stepIndex}`"
                  class="st-explain-item__step"
                >
                  <span
                    v-for="(token, tokenIndex) in tokenizeStep(step)"
                    :key="`item-${index}-token-${stepIndex}-${tokenIndex}`"
                    :class="{ 'st-calc-token--accent': token.accent }"
                  >{{ token.text }}</span>
                </code>
                <span v-if="!item.calcProc" class="portal-muted">-</span>
              </div>
            </article>
          </div>
        </template>
      </DetailDrawer>
    </div>
  </section>
</template>

<style scoped>
.st-result-page {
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

.st-tabs {
  display: flex;
  gap: 8px;
}

.st-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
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

.st-summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.st-summary-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.st-summary-card__label {
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.st-summary-card__value {
  font-size: 18px;
  font-variant-numeric: tabular-nums;
}

.st-chart-card {
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.st-card-title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
}

.st-link-button {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--fin-primary);
  cursor: pointer;
  text-decoration: underline;
  font-variant-numeric: tabular-nums;
}

.st-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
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

.st-form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.st-form-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.st-factor-result {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.st-calc-proc {
  white-space: pre-wrap;
  word-break: break-word;
  padding: 10px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface-muted);
  font-family: monospace;
  font-size: 12px;
  line-height: 1.6;
}

.st-explain-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 10px;
}

.st-explain-item {
  padding: 8px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
}

.st-explain-item__header {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.st-summary-kpi {
  margin-bottom: 2px;
}

.st-tier-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.st-tier-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--fin-border);
  border-left: 3px solid var(--fin-primary);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.st-tier-card--warning {
  border-left-color: var(--fin-warning);
}

.st-tier-card--danger {
  border-left-color: var(--fin-danger);
}

.st-tier-card--empty {
  opacity: 0.72;
}

.st-tier-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.st-tier-card__label {
  font-size: 13px;
  font-weight: 600;
}

.st-tier-card__count {
  color: var(--fin-text-secondary);
  font-size: 11px;
}

.st-tier-card__metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.st-tier-card__metric {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.st-tier-card__metric-label {
  color: var(--fin-text-secondary);
  font-size: 11px;
}

.st-tier-card__metric-value {
  font-size: 16px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.st-calc-section {
  padding: 10px 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.st-calc-section__title {
  margin: 0 0 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--fin-border);
  color: var(--fin-text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.st-calc-proc--formula {
  margin: 0;
  padding: 10px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-bg);
  color: var(--fin-text);
  font-family: var(--fin-font-mono);
  font-size: 12px;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
}

.st-calc-steps {
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.st-calc-step {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 6px 8px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface-muted);
}

.st-calc-step__index {
  flex: 0 0 20px;
  display: inline-grid;
  place-items: center;
  height: 20px;
  border-radius: 2px;
  background: var(--fin-primary-soft);
  color: var(--fin-primary);
  font-size: 11px;
  font-weight: 700;
}

.st-calc-step__code {
  flex: 1;
  min-width: 0;
  font-family: var(--fin-font-mono);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}

.st-calc-token--accent {
  color: var(--fin-primary);
  font-weight: 700;
}

.st-explain-item__step {
  display: block;
  padding: 4px 6px;
  border-left: 2px solid var(--fin-border-strong);
  font-family: var(--fin-font-mono);
  font-size: 11.5px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}

.st-explain-item__proc {
  margin-top: 4px;
  color: var(--fin-text-secondary);
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
</style>
