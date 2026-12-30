<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  FinanceChart,
  FinanceTable,
  KpiMetricStrip,
  QueryFilterBar,
  useTablePreference,
  type FinanceChartOption,
  type FinanceTableColumn,
  type KpiMetricItem,
} from '@risk-platform/shared-ui';
import {
  createCampisiMapping,
  deleteCampisiMapping,
  describeError,
  fetchBrinson,
  fetchCampisi,
  fetchContributions,
  listCampisiMappings,
  recalculateAttribution,
  type AssetAllocationRow,
  type AssetContributionRow,
  type BrinsonPortfolioRow,
  type BrinsonSectorRow,
  type CampisiMappingView,
  type CampisiPortfolioRow,
} from '../../api/performanceApi';

type TabKey = 'brinson' | 'campisi' | 'contribution';

const brinsonPreference = useTablePreference('performance-brinson');
const campisiPreference = useTablePreference('performance-campisi');
const contributionPreference = useTablePreference('performance-contribution');
const mappingPreference = useTablePreference('performance-campisi-mappings');

const activeTab = ref<TabKey>('brinson');
const portId = ref('DEMO_PTL_001');
const startDate = ref('2026-12-01');
const endDate = ref('2026-12-30');
const bizDate = ref('2026-12-30');

const loading = ref(false);
const loadError = ref<string | null>(null);
const selectedBrinsonPortId = ref('');
const selectedCampisiPortId = ref('');

const brinsonPortfolio = ref<BrinsonPortfolioRow[]>([]);
const brinsonSector = ref<BrinsonSectorRow[]>([]);
const campisiPortfolio = ref<CampisiPortfolioRow[]>([]);
const campisiItems = ref<Record<string, unknown>[]>([]);
const assetAllocation = ref<AssetAllocationRow[]>([]);
const assetContribution = ref<AssetContributionRow[]>([]);

const recalculating = ref(false);
const recalcNotice = ref<string | null>(null);
const recalcError = ref<string | null>(null);

const mappingDrawerVisible = ref(false);
const mappingLoading = ref(false);
const mappingSaving = ref(false);
const mappingError = ref<string | null>(null);
const mappingRows = ref<CampisiMappingView[]>([]);
const mappingForm = reactive({
  fcType: '利率债',
  level1ModuleCode: 'L1_RATE',
  level2SectionName: '国债',
  level2ModuleCode: 'L2_GOV',
  rateClass: 'AAA',
  decisionRules: '',
  yieldName: '',
  yieldCode: '',
  noRiskYieldName: '',
  noRiskYieldCode: '',
  level1SectionName: '债券',
});

function numberValue(value: unknown): number {
  const parsed = Number(String(value ?? 0).replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function metricTone(value: unknown): 'up' | 'down' | 'default' {
  const numeric = numberValue(value);
  if (numeric > 0) {
    return 'up';
  }
  if (numeric < 0) {
    return 'down';
  }
  return 'default';
}

function metricValue(value: unknown): string | number {
  if (value === null || value === undefined || value === '') {
    return '-';
  }
  return value as string | number;
}

const kpiItems = computed<KpiMetricItem[]>(() => {
  if (activeTab.value === 'campisi') {
    const first = campisiPortfolio.value[0] ?? {};
    return [
      { key: 'intIncome', title: '利息收入', value: metricValue(first.intIncome), tone: 'primary' },
      { key: 'totalRevenuePer', title: '总收益率', value: metricValue(first.totalRevenuePer), tone: metricTone(first.totalRevenuePer) },
      { key: 'pxXy', title: '票息效应', value: metricValue(first.pxXy), tone: metricTone(first.pxXy) },
      { key: 'jgslXy', title: '收敛效应', value: metricValue(first.jgslXy), tone: metricTone(first.jgslXy) },
      { key: 'zbld', title: '资本利得', value: metricValue(first.zbld), tone: metricTone(first.zbld) },
    ];
  }
  if (activeTab.value === 'contribution') {
    const first = assetContribution.value[0] ?? {};
    return [
      { key: 'conReturnPort', title: '组合收益贡献', value: metricValue(first.conReturnPort), tone: metricTone(first.conReturnPort) },
      { key: 'conReturnLlz', title: '利率债贡献', value: metricValue(first.conReturnLlz), tone: metricTone(first.conReturnLlz) },
      { key: 'conReturnGmjj', title: '公募基金贡献', value: metricValue(first.conReturnGmjj), tone: metricTone(first.conReturnGmjj) },
      { key: 'conReturnPtg', title: '普通股贡献', value: metricValue(first.conReturnPtg), tone: metricTone(first.conReturnPtg) },
      { key: 'conReturnQt', title: '其他贡献', value: metricValue(first.conReturnQt), tone: metricTone(first.conReturnQt) },
    ];
  }
  const first = brinsonPortfolio.value[0] ?? {};
  return [
    { key: 'portReturn', title: '组合收益', value: metricValue(first.portReturn), tone: metricTone(first.portReturn) },
    { key: 'benchmarkReturn', title: '基准收益', value: metricValue(first.benchmarkReturn), tone: 'default' },
    { key: 'alphaReturn', title: '超额收益', value: metricValue(first.alphaReturn), tone: metricTone(first.alphaReturn) },
    { key: 'arReturn', title: '资产配置', value: metricValue(first.arReturn), tone: metricTone(first.arReturn) },
    { key: 'srReturn', title: '个券选择', value: metricValue(first.srReturn), tone: metricTone(first.srReturn) },
  ];
});

function onBrinsonRowClick(row: BrinsonPortfolioRow): void {
  selectedBrinsonPortId.value = String(row.portId ?? '');
}

function onCampisiRowClick(row: CampisiPortfolioRow): void {
  selectedCampisiPortId.value = String(row.portId ?? '');
}

function pickBrinsonPortfolio(): Record<string, any> {
  if (!selectedBrinsonPortId.value) {
    return brinsonPortfolio.value[0] ?? {};
  }
  return (
    brinsonPortfolio.value.find((item) => item.portId === selectedBrinsonPortId.value) ??
    brinsonPortfolio.value[0] ??
    {}
  );
}

function pickCampisiPortfolio(): Record<string, any> {
  if (!selectedCampisiPortId.value) {
    return campisiPortfolio.value[0] ?? {};
  }
  return (
    campisiPortfolio.value.find((item) => item.portId === selectedCampisiPortId.value) ??
    campisiPortfolio.value[0] ??
    {}
  );
}

const brinsonChartOption = computed<FinanceChartOption>(() => {
  const first = pickBrinsonPortfolio();
  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { data: ['资产配置', '个券选择', '交互收益'] },
    grid: { left: 52, right: 24, top: 36, bottom: 28 },
    xAxis: { type: 'category', data: [String(first.portId ?? portId.value)] },
    yAxis: { type: 'value' },
    series: [
      {
        name: '资产配置',
        type: 'bar',
        data: [numberValue(first.arReturn)],
      },
      {
        name: '个券选择',
        type: 'bar',
        data: [numberValue(first.srReturn)],
      },
      {
        name: '交互收益',
        type: 'bar',
        data: [numberValue(first.crossReturn)],
      },
    ],
  };
});

const campisiChartOption = computed<FinanceChartOption>(() => {
  const first = pickCampisiPortfolio();
  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { data: ['票息效应', '收敛效应', '资本利得', '国债曲线', '利差效应'] },
    grid: { left: 52, right: 24, top: 36, bottom: 28 },
    xAxis: {
      type: 'category',
      data: ['票息效应', '收敛效应', '资本利得', '国债曲线', '利差效应'],
    },
    yAxis: { type: 'value' },
    series: [
      {
        name: 'Campisi 收益分解',
        type: 'bar',
        data: [
          numberValue(first.pxXy),
          numberValue(first.jgslXy),
          numberValue(first.zbld),
          numberValue(first.gzqxXy),
          numberValue(first.lcXy),
        ],
      },
    ],
  };
});

const contributionChartOption = computed<FinanceChartOption>(() => {
  const first = assetContribution.value[0] ?? {};
  return {
    tooltip: { trigger: 'axis' },
    legend: { data: ['资产收益贡献'] },
    grid: { left: 52, right: 24, top: 40, bottom: 32 },
    xAxis: {
      type: 'category',
      data: ['利率债', '公募基金', '普通股', '其他'],
    },
    yAxis: { type: 'value' },
    series: [
      {
        name: '资产收益贡献',
        type: 'bar',
        data: [
          numberValue(first.conReturnLlz),
          numberValue(first.conReturnGmjj),
          numberValue(first.conReturnPtg),
          numberValue(first.conReturnQt),
        ],
      },
    ],
  };
});

const brinsonColumns: FinanceTableColumn<BrinsonPortfolioRow>[] = [
  { key: 'portId', title: '组合代码', width: 140, fixed: 'left', sortable: true },
  { key: 'portName', title: '组合名称', width: 180 },
  { key: 'benchmarkName', title: '基准名称', width: 160 },
  { key: 'portReturn', title: '组合收益', width: 110, align: 'right' },
  { key: 'benchmarkReturn', title: '基准收益', width: 110, align: 'right' },
  { key: 'alphaReturn', title: '超额收益', width: 110, align: 'right' },
  { key: 'arReturn', title: '资产配置', width: 110, align: 'right' },
  { key: 'srReturn', title: '个券选择', width: 110, align: 'right' },
  { key: 'crossReturn', title: '交互收益', width: 110, align: 'right' },
];

const sectorColumns: FinanceTableColumn<BrinsonSectorRow>[] = [
  { key: 'sectorId', title: '行业代码', width: 120, fixed: 'left', sortable: true },
  { key: 'sectorName', title: '行业名称', width: 160 },
  { key: 'sectorPortW', title: '组合权重', width: 110, align: 'right' },
  { key: 'sectorBenchmarkW', title: '基准权重', width: 110, align: 'right' },
  { key: 'alphaReturn', title: '超额收益', width: 110, align: 'right' },
  { key: 'arReturn', title: '资产配置', width: 110, align: 'right' },
  { key: 'srReturn', title: '个券选择', width: 110, align: 'right' },
  { key: 'carinoRatio', title: 'Carino系数', width: 120, align: 'right' },
];

const campisiColumns: FinanceTableColumn<CampisiPortfolioRow>[] = [
  { key: 'portId', title: '组合代码', width: 140, fixed: 'left', sortable: true },
  { key: 'portName', title: '组合名称', width: 180 },
  { key: 'intIncome', title: '利息收入', width: 110, align: 'right' },
  { key: 'pxXy', title: '票息效应', width: 110, align: 'right' },
  { key: 'jgslXy', title: '收敛效应', width: 110, align: 'right' },
  { key: 'zbld', title: '资本利得', width: 110, align: 'right' },
  { key: 'gzqxXy', title: '国债曲线', width: 110, align: 'right' },
  { key: 'lcXy', title: '利差效应', width: 110, align: 'right' },
  { key: 'totalIncome', title: '总收益', width: 110, align: 'right' },
  { key: 'totalRevenuePer', title: '总收益率', width: 120, align: 'right' },
];

const allocationColumns: FinanceTableColumn<AssetAllocationRow>[] = [
  { key: 'portId', title: '组合代码', width: 140, fixed: 'left', sortable: true },
  { key: 'validDate', title: '估值日期', width: 120 },
  { key: 'totalAssetRatioZq', title: '债券占比', width: 120, align: 'right' },
  { key: 'totalAssetRatioGmjj', title: '公募基金占比', width: 130, align: 'right' },
  { key: 'totalAssetRatioQyltz', title: '权益类占比', width: 130, align: 'right' },
];

const contributionColumns: FinanceTableColumn<AssetContributionRow>[] = [
  { key: 'portId', title: '组合代码', width: 140, fixed: 'left', sortable: true },
  { key: 'validDate', title: '估值日期', width: 120 },
  { key: 'conReturnPort', title: '组合收益贡献', width: 130, align: 'right' },
  { key: 'conReturnLlz', title: '利率债贡献', width: 120, align: 'right' },
  { key: 'conReturnGmjj', title: '公募基金贡献', width: 130, align: 'right' },
  { key: 'conReturnPtg', title: '普通股贡献', width: 120, align: 'right' },
  { key: 'conReturnQt', title: '其他贡献', width: 110, align: 'right' },
];

const mappingColumns: FinanceTableColumn<CampisiMappingView>[] = [
  { key: 'fcType', title: '大类', width: 100, fixed: 'left', sortable: true },
  { key: 'level1ModuleCode', title: '一级模块', width: 110 },
  { key: 'level2SectionName', title: '二级板块', width: 130 },
  { key: 'rateClass', title: '评级', width: 90 },
  { key: 'decisionRules', title: '判断规则', width: 190 },
  { key: 'yieldName', title: '信用曲线', width: 170 },
  { key: 'yieldCode', title: '曲线代码', width: 130 },
  { key: 'actions', title: '操作', width: 90, fixed: 'right', sortable: false },
];

async function loadBrinson(): Promise<void> {
  try {
    const result = await fetchBrinson({
      portId: portId.value.trim(),
      startDate: startDate.value || undefined,
      endDate: endDate.value || undefined,
    });
    brinsonPortfolio.value = Array.isArray(result.portfolio) ? result.portfolio : [];
    brinsonSector.value = Array.isArray(result.sector) ? result.sector : [];
  } catch {
    brinsonPortfolio.value = [];
    brinsonSector.value = [];
  }
}

async function loadCampisi(): Promise<void> {
  try {
    const result = await fetchCampisi({
      portId: portId.value.trim(),
      startDate: startDate.value || undefined,
      endDate: endDate.value || undefined,
    });
    campisiPortfolio.value = Array.isArray(result.portfolio) ? result.portfolio : [];
    campisiItems.value = Array.isArray(result.items) ? result.items : [];
  } catch {
    campisiPortfolio.value = [];
    campisiItems.value = [];
  }
}

async function loadContributions(): Promise<void> {
  try {
    const result = await fetchContributions({
      portId: portId.value.trim(),
      bizDate: bizDate.value || undefined,
    });
    assetAllocation.value = Array.isArray(result.assetAllocation) ? result.assetAllocation : [];
    assetContribution.value = Array.isArray(result.contribution) ? result.contribution : [];
  } catch {
    assetAllocation.value = [];
    assetContribution.value = [];
  }
}

async function loadAll(): Promise<void> {
  loadError.value = null;
  if (!portId.value.trim()) {
    loadError.value = '组合代码不能为空';
    return;
  }
  loading.value = true;
  try {
    await Promise.all([loadBrinson(), loadCampisi(), loadContributions()]);
  } finally {
    loading.value = false;
  }
}

function onSearch(): void {
  void loadAll();
}

function onReset(): void {
  portId.value = 'DEMO_PTL_001';
  startDate.value = '2026-12-01';
  endDate.value = '2026-12-30';
  bizDate.value = '2026-12-30';
  void loadAll();
}

function switchTab(tab: TabKey): void {
  activeTab.value = tab;
}

async function loadMappings(): Promise<void> {
  mappingLoading.value = true;
  mappingError.value = null;
  try {
    mappingRows.value = await listCampisiMappings();
  } catch (error) {
    mappingRows.value = [];
    mappingError.value = describeError(error).message;
  } finally {
    mappingLoading.value = false;
  }
}

async function openMappingDrawer(): Promise<void> {
  mappingDrawerVisible.value = true;
  mappingError.value = null;
  await loadMappings();
}

async function submitMapping(): Promise<void> {
  mappingError.value = null;
  if (!mappingForm.decisionRules.trim()) {
    mappingError.value = '判断规则不能为空';
    return;
  }
  mappingSaving.value = true;
  try {
    await createCampisiMapping({
      fcType: mappingForm.fcType.trim() || undefined,
      level1ModuleCode: mappingForm.level1ModuleCode.trim() || undefined,
      level2SectionName: mappingForm.level2SectionName.trim() || undefined,
      level2ModuleCode: mappingForm.level2ModuleCode.trim() || undefined,
      rateClass: mappingForm.rateClass.trim() || undefined,
      decisionRules: mappingForm.decisionRules.trim(),
      yieldName: mappingForm.yieldName.trim() || undefined,
      yieldCode: mappingForm.yieldCode.trim() || undefined,
      noRiskYieldName: mappingForm.noRiskYieldName.trim() || undefined,
      noRiskYieldCode: mappingForm.noRiskYieldCode.trim() || undefined,
      level1SectionName: mappingForm.level1SectionName.trim() || undefined,
    });
    mappingForm.decisionRules = '';
    await loadMappings();
  } catch (error) {
    mappingError.value = describeError(error).message;
  } finally {
    mappingSaving.value = false;
  }
}

async function removeMapping(row: CampisiMappingView): Promise<void> {
  if (!row.decisionRules) {
    return;
  }
  mappingError.value = null;
  try {
    await deleteCampisiMapping(row.decisionRules);
    await loadMappings();
  } catch (error) {
    mappingError.value = describeError(error).message;
  }
}

async function submitRecalculate(): Promise<void> {
  recalcError.value = null;
  recalcNotice.value = null;
  if (!portId.value.trim()) {
    recalcError.value = '组合代码不能为空';
    return;
  }
  recalculating.value = true;
  try {
    const receipt = await recalculateAttribution({
      portId: portId.value.trim(),
      startDate: startDate.value || undefined,
      endDate: endDate.value || undefined,
    });
    recalcNotice.value = `重算任务已提交：${String(receipt.taskId ?? '')}`;
  } catch (error) {
    recalcError.value = describeError(error).message;
  } finally {
    recalculating.value = false;
  }
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <section class="attr-page" data-testid="attribution-page">
    <header class="attr-page__header">
      <div>
        <h2 class="attr-page__title">收益分解与归因</h2>
        <p class="attr-page__subtitle">Brinson / Campisi / 资产贡献 Tab 拆解、映射配置与异步重算</p>
      </div>
      <div class="attr-page__actions">
        <button
          type="button"
          class="portal-button portal-button--small"
          data-testid="open-campisi-mapping-drawer"
          @click="openMappingDrawer"
        >
          映射配置
        </button>
        <button
          type="button"
          class="portal-button portal-button--small portal-button--primary"
          :disabled="recalculating"
          data-testid="attribution-recalculate-button"
          @click="submitRecalculate"
        >
          {{ recalculating ? '提交中…' : '触发异步重算' }}
        </button>
      </div>
    </header>

    <QueryFilterBar
      title="归因筛选"
      :loading="loading"
      :active-count="[portId, startDate, endDate, bizDate].filter(Boolean).length"
      @search="onSearch"
      @reset="onReset"
    >
      <label class="attr-filter-field">
        <span>组合代码</span>
        <input
          v-model="portId"
          class="portal-input attr-filter-input"
          type="text"
          data-testid="attribution-port-id"
          @keyup.enter="onSearch"
        />
      </label>
      <label class="attr-filter-field">
        <span>开始日期</span>
        <input
          v-model="startDate"
          class="portal-input attr-filter-input"
          type="date"
          data-testid="attribution-start-date"
        />
      </label>
      <label class="attr-filter-field">
        <span>结束日期</span>
        <input
          v-model="endDate"
          class="portal-input attr-filter-input"
          type="date"
          data-testid="attribution-end-date"
        />
      </label>
      <label class="attr-filter-field">
        <span>平台日</span>
        <input
          v-model="bizDate"
          class="portal-input attr-filter-input"
          type="date"
          data-testid="attribution-biz-date"
        />
      </label>
    </QueryFilterBar>

    <div v-if="recalcNotice" class="portal-alert portal-alert--success" data-testid="attribution-recalculate-notice">
      {{ recalcNotice }}
    </div>
    <div v-if="recalcError" class="portal-alert portal-alert--error" data-testid="attribution-recalculate-error">
      {{ recalcError }}
    </div>
    <div v-if="loadError" class="portal-alert portal-alert--error" data-testid="attribution-error">
      {{ loadError }}
    </div>

    <KpiMetricStrip
      class="attr-kpi"
      :items="kpiItems"
      :loading="loading"
      :selectable="false"
    />

    <div class="attr-tabs">
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'brinson' }"
        data-testid="tab-attribution-brinson"
        @click="switchTab('brinson')"
      >
        Brinson 归因
      </button>
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'campisi' }"
        data-testid="tab-attribution-campisi"
        @click="switchTab('campisi')"
      >
        Campisi 归因
      </button>
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'contribution' }"
        data-testid="tab-attribution-contribution"
        @click="switchTab('contribution')"
      >
        资产贡献
      </button>
    </div>

    <div v-show="activeTab === 'brinson'" class="attr-tab-panel" data-testid="attribution-brinson-panel">
      <div class="attr-chart-card" data-testid="attribution-brinson-chart">
        <div class="attr-card-title">Brinson 归因拆解</div>
        <FinanceChart :option="brinsonChartOption" :height="260" :loading="loading" />
      </div>
      <div data-testid="attribution-brinson-table">
        <FinanceTable
          :columns="brinsonColumns"
          :data="brinsonPortfolio"
          row-key="portId"
          table-id="performance-brinson"
          :loading="loading"
          :height="240"
          :preference-loader="brinsonPreference.preferenceLoader"
          :preference-saver="brinsonPreference.preferenceSaver"
          @row-click="onBrinsonRowClick"
        />
      </div>
      <div data-testid="attribution-brinson-sector-table">
        <FinanceTable
          :columns="sectorColumns"
          :data="brinsonSector"
          row-key="sectorId"
          table-id="performance-brinson-sector"
          :loading="loading"
          :height="240"
        />
      </div>
    </div>

    <div v-show="activeTab === 'campisi'" class="attr-tab-panel" data-testid="attribution-campisi-panel">
      <div class="attr-chart-card" data-testid="attribution-campisi-chart">
        <div class="attr-card-title">Campisi 收益分解</div>
        <FinanceChart :option="campisiChartOption" :height="260" :loading="loading" />
      </div>
      <div data-testid="attribution-campisi-table">
        <FinanceTable
          :columns="campisiColumns"
          :data="campisiPortfolio"
          row-key="portId"
          table-id="performance-campisi"
          :loading="loading"
          :height="240"
          :preference-loader="campisiPreference.preferenceLoader"
          :preference-saver="campisiPreference.preferenceSaver"
          @row-click="onCampisiRowClick"
        />
      </div>
    </div>

    <div v-show="activeTab === 'contribution'" class="attr-tab-panel" data-testid="attribution-contribution-panel">
      <div class="attr-chart-card" data-testid="attribution-contribution-chart">
        <div class="attr-card-title">资产收益贡献</div>
        <FinanceChart :option="contributionChartOption" :height="260" :loading="loading" />
      </div>
      <div data-testid="attribution-allocation-table">
        <FinanceTable
          :columns="allocationColumns"
          :data="assetAllocation"
          row-key="portId"
          table-id="performance-asset-allocation"
          :loading="loading"
          :height="220"
        />
      </div>
      <div data-testid="attribution-contribution-table">
        <FinanceTable
          :columns="contributionColumns"
          :data="assetContribution"
          row-key="portId"
          table-id="performance-asset-contribution"
          :loading="loading"
          :height="220"
          :preference-loader="contributionPreference.preferenceLoader"
          :preference-saver="contributionPreference.preferenceSaver"
        />
      </div>
    </div>

    <div
      v-if="mappingDrawerVisible"
      class="portal-drawer-overlay"
      data-testid="campisi-mapping-overlay"
      @click.self="mappingDrawerVisible = false"
    >
      <aside class="portal-drawer" data-testid="campisi-mapping-drawer">
        <div class="portal-drawer__header">
          <h3>Campisi 映射配置（MySQL tm_campisi_mapping）</h3>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-campisi-mapping"
            @click="mappingDrawerVisible = false"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div v-if="mappingError" class="portal-alert portal-alert--error" data-testid="campisi-mapping-error">
            {{ mappingError }}
          </div>
          <div class="attr-mapping-form">
            <label class="attr-filter-field">
              <span>判断规则</span>
              <input
                v-model="mappingForm.decisionRules"
                class="portal-input"
                type="text"
                data-testid="campisi-mapping-decisionRules"
              />
            </label>
            <label class="attr-filter-field">
              <span>大类</span>
              <input
                v-model="mappingForm.fcType"
                class="portal-input"
                type="text"
                data-testid="campisi-mapping-fcType"
              />
            </label>
            <label class="attr-filter-field">
              <span>评级</span>
              <input
                v-model="mappingForm.rateClass"
                class="portal-input"
                type="text"
                data-testid="campisi-mapping-rateClass"
              />
            </label>
            <label class="attr-filter-field">
              <span>信用曲线名称</span>
              <input
                v-model="mappingForm.yieldName"
                class="portal-input"
                type="text"
                data-testid="campisi-mapping-yieldName"
              />
            </label>
            <label class="attr-filter-field">
              <span>信用曲线代码</span>
              <input
                v-model="mappingForm.yieldCode"
                class="portal-input"
                type="text"
                data-testid="campisi-mapping-yieldCode"
              />
            </label>
            <div class="attr-mapping-form__actions">
              <button
                type="button"
                class="portal-button portal-button--primary portal-button--small"
                :disabled="mappingSaving"
                data-testid="save-campisi-mapping"
                @click="submitMapping"
              >
                {{ mappingSaving ? '保存中…' : '保存映射' }}
              </button>
            </div>
          </div>
          <div data-testid="campisi-mapping-list">
            <FinanceTable
              :columns="mappingColumns"
              :data="mappingRows"
              row-key="decisionRules"
              table-id="performance-campisi-mappings"
              :loading="mappingLoading"
              :height="300"
              :preference-loader="mappingPreference.preferenceLoader"
              :preference-saver="mappingPreference.preferenceSaver"
            >
              <template #cell-actions="{ row }">
                <button
                  type="button"
                  class="portal-button portal-button--small portal-button--danger"
                  :data-testid="`delete-campisi-mapping-${row.decisionRules}`"
                  @click.stop="removeMapping(row)"
                >
                  删除
                </button>
              </template>
            </FinanceTable>
          </div>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.attr-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.attr-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.attr-page__title {
  margin: 0;
  font-size: 17px;
}

.attr-page__subtitle {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.attr-page__actions {
  display: flex;
  gap: 8px;
}

.attr-filter-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.attr-filter-input {
  width: 180px;
  min-width: 180px;
  max-width: 100%;
}

.attr-tabs {
  display: flex;
  gap: 8px;
}

.attr-tab-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.attr-kpi {
  margin-bottom: 2px;
}

.attr-chart-card {
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.attr-card-title {
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 600;
}

.attr-mapping-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 12px;
}

.attr-mapping-form__actions {
  display: flex;
  align-items: flex-end;
}
</style>
