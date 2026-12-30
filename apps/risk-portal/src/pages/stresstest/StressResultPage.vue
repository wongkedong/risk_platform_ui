<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import {
  FinanceChart,
  FinanceTable,
  ImportExportBar,
  QueryFilterBar,
  formatAmount,
  formatPercent,
  useTablePreference,
  type FinanceChartOption,
  type FinanceTableColumn,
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

const summaryCards = computed(() => [
  {
    key: 'portfolioCount',
    label: '组合数量',
    value: String(summary.value.portfolioCount ?? portfolios.value.length),
    testid: 'stress-summary-portfolio-count',
  },
  {
    key: 'totalNetAsset',
    label: '合计净资产',
    value: formatAmount(summary.value.totalNetAsset as string | number, { precision: 2 }),
    testid: 'stress-summary-total-net-asset',
  },
  {
    key: 'totalPnl',
    label: '合计轻度损益',
    value: formatAmount(summary.value.totalPnl as string | number, { precision: 2 }),
    testid: 'stress-summary-total-pnl',
  },
  {
    key: 'worstPortId',
    label: '最差冲击组合',
    value: String(summary.value.worstPortId ?? '-'),
    testid: 'stress-summary-worst-port',
  },
]);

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

async function openExplain(portId: string, indId: string): Promise<void> {
  explainVisible.value = true;
  explainLoading.value = true;
  explainError.value = null;
  explainData.value = null;
  explainPortId.value = portId;
  explainIndId.value = indId;
  try {
    explainData.value = await fetchStressExplain(testId.value.trim(), { portId, indId });
  } catch (err) {
    explainError.value = describeError(err).message;
  } finally {
    explainLoading.value = false;
  }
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

      <div class="st-summary-grid" data-testid="stress-result-summary">
        <article
          v-for="card in summaryCards"
          :key="card.key"
          class="st-summary-card"
          :data-testid="card.testid"
        >
          <span class="st-summary-card__label">{{ card.label }}</span>
          <strong class="st-summary-card__value">{{ card.value }}</strong>
        </article>
      </div>

      <div class="st-chart-card" data-testid="stress-result-chart">
        <div class="st-card-title">组合级轻度冲击对比</div>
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
        />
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

    <div
      v-if="explainVisible"
      class="portal-drawer-overlay"
      data-testid="calc-proc-overlay"
      @click.self="explainVisible = false"
    >
      <aside class="portal-drawer" data-testid="calc-proc-drawer">
        <div class="portal-drawer__header">
          <h3>CALC_PROC 计算过程：{{ explainPortId }} / {{ explainIndId }}</h3>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-calc-proc"
            @click="explainVisible = false"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div v-if="explainError" class="portal-alert portal-alert--error" data-testid="calc-proc-error">
            {{ explainError }}
          </div>
          <div v-if="explainLoading" class="portal-muted" data-testid="calc-proc-loading">
            加载计算过程…
          </div>
          <template v-else>
            <div class="st-calc-proc" data-testid="calc-proc-content">
              {{ explainData?.calcProc || '暂无计算过程' }}
            </div>
            <div class="st-explain-list" data-testid="calc-proc-items">
              <article
                v-for="(item, index) in explainData?.items ?? []"
                :key="`${item.level ?? ''}-${item.indId ?? ''}-${index}`"
                class="st-explain-item"
              >
                <div class="st-explain-item__header">
                  <strong>{{ item.level ?? '-' }} · {{ item.indId ?? '-' }}</strong>
                  <span>{{ formatDecimal(item.indValue, 6) }}</span>
                </div>
                <div class="st-explain-item__proc">{{ item.calcProc || '-' }}</div>
              </article>
            </div>
          </template>
        </div>
      </aside>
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
  width: 220px;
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

.st-explain-item__proc {
  margin-top: 4px;
  color: var(--fin-text-secondary);
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
