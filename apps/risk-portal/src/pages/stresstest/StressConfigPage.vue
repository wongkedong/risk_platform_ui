<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  FinanceTable,
  QueryFilterBar,
  useTablePreference,
  type FinanceTableColumn,
} from '@risk-platform/shared-ui';
import {
  createLiquidityCoeff,
  createStressScenario,
  createStressTemplate,
  deleteLiquidityCoeff,
  deleteStressScenario,
  deleteStressTemplate,
  describeError,
  listLiquidityCoeffs,
  listStressScenarios,
  listStressTemplates,
  updateLiquidityCoeff,
  updateStressScenario,
  updateStressTemplate,
  type LiquidityCoeffView,
  type StressScenarioView,
  type StressTemplateView,
} from '../../api/stresstestApi';

type TabKey = 'scenarios' | 'templates' | 'liquidity';

const scenarioPreference = useTablePreference('stresstest-scenarios');
const templatePreference = useTablePreference('stresstest-templates');
const liquidityPreference = useTablePreference('stresstest-liquidity-coeffs');

const activeTab = ref<TabKey>('scenarios');
const keyword = ref('');
const loading = ref(false);
const error = ref<string | null>(null);
const notice = ref<string | null>(null);

const scenarios = ref<StressScenarioView[]>([]);
const templates = ref<StressTemplateView[]>([]);
const liquidityCoeffs = ref<LiquidityCoeffView[]>([]);

const scenarioTypes = [
  { value: 'RATE', label: '利率' },
  { value: 'CREDIT_SPREAD', label: '信用利差' },
  { value: 'EQUITY', label: '权益' },
  { value: 'LIQUIDITY', label: '流动性' },
  { value: 'COMPOSITE', label: '综合' },
];

function shockKeyForType(type: string): string {
  switch (type) {
    case 'CREDIT_SPREAD':
      return 'creditSpreadBp';
    case 'EQUITY':
      return 'equityDropPct';
    case 'LIQUIDITY':
      return 'redemptionRatePct';
    default:
      return 'rateShiftBp';
  }
}

function shockUnitForType(type: string): string {
  return type === 'EQUITY' || type === 'LIQUIDITY' ? '%' : 'bp';
}

function firstShockValue(shockParams: Record<string, unknown> | undefined, type: string): string {
  if (!shockParams) {
    return '';
  }
  const preferred = shockParams[shockKeyForType(type)];
  if (preferred !== undefined && preferred !== null) {
    return String(preferred);
  }
  const keys = Object.keys(shockParams);
  return keys.length > 0 ? String(shockParams[keys[0]]) : '';
}

const filteredScenarios = computed(() => {
  const text = keyword.value.trim().toLowerCase();
  if (!text) {
    return scenarios.value;
  }
  return scenarios.value.filter((row) =>
    [row.scenarioCode, row.scenarioName, row.scenarioType, row.status]
      .filter((item) => item !== undefined && item !== null)
      .some((item) => String(item).toLowerCase().includes(text)),
  );
});

const filteredTemplates = computed(() => {
  const text = keyword.value.trim().toLowerCase();
  if (!text) {
    return templates.value;
  }
  return templates.value.filter((row) =>
    [row.templateCode, row.templateName, row.scenarioIds?.join(','), row.portIds?.join(',')]
      .filter((item) => item !== undefined && item !== null)
      .some((item) => String(item).toLowerCase().includes(text)),
  );
});

const filteredLiquidity = computed(() => {
  const text = keyword.value.trim().toLowerCase();
  if (!text) {
    return liquidityCoeffs.value;
  }
  return liquidityCoeffs.value.filter((row) =>
    [row.assetClass, row.termBucket, row.effectiveDate]
      .filter((item) => item !== undefined && item !== null)
      .some((item) => String(item).toLowerCase().includes(text)),
  );
});

const scenarioColumns: FinanceTableColumn<StressScenarioView>[] = [
  { key: 'scenarioCode', title: '情景编码', width: 170, fixed: 'left', sortable: true },
  { key: 'scenarioName', title: '情景名称', width: 180 },
  { key: 'scenarioType', title: '情景类型', width: 130 },
  {
    key: 'shockParams',
    title: '冲击参数',
    width: 220,
    formatter: (value: unknown) => (value ? JSON.stringify(value) : '-'),
  },
  { key: 'status', title: '状态', width: 100 },
  { key: 'actions', title: '操作', width: 150, fixed: 'right', sortable: false },
];

const templateColumns: FinanceTableColumn<StressTemplateView>[] = [
  { key: 'templateCode', title: '模板编码', width: 170, fixed: 'left', sortable: true },
  { key: 'templateName', title: '模板名称', width: 190 },
  {
    key: 'scenarioIds',
    title: '绑定情景',
    width: 160,
    formatter: (value: unknown) => (Array.isArray(value) ? value.join(', ') : String(value ?? '-')),
  },
  {
    key: 'portIds',
    title: '组合范围',
    width: 220,
    formatter: (value: unknown) => (Array.isArray(value) ? value.join(', ') : String(value ?? '-')),
  },
  {
    key: 'isDefault',
    title: '默认模板',
    width: 100,
    formatter: (value: unknown) => (value ? '是' : '否'),
  },
  { key: 'actions', title: '操作', width: 150, fixed: 'right', sortable: false },
];

const liquidityColumns: FinanceTableColumn<LiquidityCoeffView>[] = [
  { key: 'assetClass', title: '资产大类', width: 150, fixed: 'left', sortable: true },
  { key: 'termBucket', title: '期限档位', width: 140 },
  { key: 'conversionCoeff', title: '折算系数', width: 130, align: 'right' },
  { key: 'redemptionShockRate', title: '赎回冲击率', width: 130, align: 'right' },
  { key: 'effectiveDate', title: '生效日期', width: 130 },
  { key: 'actions', title: '操作', width: 150, fixed: 'right', sortable: false },
];

// ------------------------------------------------------------------ state loading

async function loadScenarios(): Promise<void> {
  try {
    scenarios.value = await listStressScenarios();
  } catch (err) {
    scenarios.value = [];
    error.value = describeError(err).message;
  }
}

async function loadTemplates(): Promise<void> {
  try {
    templates.value = await listStressTemplates();
  } catch (err) {
    templates.value = [];
    error.value = describeError(err).message;
  }
}

async function loadLiquidity(): Promise<void> {
  try {
    liquidityCoeffs.value = await listLiquidityCoeffs();
  } catch (err) {
    liquidityCoeffs.value = [];
    error.value = describeError(err).message;
  }
}

async function loadAll(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    await Promise.all([loadScenarios(), loadTemplates(), loadLiquidity()]);
  } finally {
    loading.value = false;
  }
}

function switchTab(tab: TabKey): void {
  activeTab.value = tab;
}

function onSearch(): void {
  // keyword filtering is reactive locally
}

function onReset(): void {
  keyword.value = '';
}

// ------------------------------------------------------------------ scenario form

const scenarioDrawerVisible = ref(false);
const scenarioEditingId = ref<number | null>(null);
const scenarioSaving = ref(false);
const scenarioError = ref<string | null>(null);
const scenarioForm = reactive({
  scenarioCode: '',
  scenarioName: '',
  scenarioType: 'RATE',
  status: 'ACTIVE',
  shockValue: '50',
});

function openScenarioDrawer(row?: StressScenarioView): void {
  scenarioError.value = null;
  if (row) {
    scenarioEditingId.value = row.id ?? null;
    scenarioForm.scenarioCode = row.scenarioCode;
    scenarioForm.scenarioName = row.scenarioName;
    scenarioForm.scenarioType = row.scenarioType;
    scenarioForm.status = row.status ?? 'ACTIVE';
    scenarioForm.shockValue = firstShockValue(row.shockParams, row.scenarioType);
  } else {
    scenarioEditingId.value = null;
    scenarioForm.scenarioCode = '';
    scenarioForm.scenarioName = '';
    scenarioForm.scenarioType = 'RATE';
    scenarioForm.status = 'ACTIVE';
    scenarioForm.shockValue = '50';
  }
  scenarioDrawerVisible.value = true;
}

async function submitScenario(): Promise<void> {
  scenarioError.value = null;
  if (!scenarioForm.scenarioCode.trim() || !scenarioForm.scenarioName.trim()) {
    scenarioError.value = '情景编码与情景名称不能为空';
    return;
  }
  const numericShock = Number(scenarioForm.shockValue);
  if (!Number.isFinite(numericShock)) {
    scenarioError.value = '冲击参数必须为数字';
    return;
  }
  const payload = {
    scenarioCode: scenarioForm.scenarioCode.trim(),
    scenarioName: scenarioForm.scenarioName.trim(),
    scenarioType: scenarioForm.scenarioType,
    shockParams: { [shockKeyForType(scenarioForm.scenarioType)]: numericShock },
    status: scenarioForm.status,
  };
  scenarioSaving.value = true;
  try {
    if (scenarioEditingId.value !== null) {
      await updateStressScenario(scenarioEditingId.value, payload);
      notice.value = `压测情景已更新：${payload.scenarioCode}`;
    } else {
      await createStressScenario(payload);
      notice.value = `压测情景已创建：${payload.scenarioCode}`;
    }
    scenarioDrawerVisible.value = false;
    await loadScenarios();
  } catch (err) {
    scenarioError.value = describeError(err).message;
  } finally {
    scenarioSaving.value = false;
  }
}

async function removeScenario(row: StressScenarioView): Promise<void> {
  if (row.id === undefined) {
    return;
  }
  error.value = null;
  try {
    await deleteStressScenario(row.id);
    notice.value = `压测情景已删除：${row.scenarioCode}`;
    await loadScenarios();
  } catch (err) {
    error.value = describeError(err).message;
  }
}

// ------------------------------------------------------------------ template form

const templateDrawerVisible = ref(false);
const templateEditingId = ref<number | null>(null);
const templateSaving = ref(false);
const templateError = ref<string | null>(null);
const templateForm = reactive({
  templateCode: '',
  templateName: '',
  scenarioIdsText: '101',
  outputIndicatorsText: 'NET_VALUE_FALL_AMT,NET_VALUE_FALL_RATE',
  portIdsText: 'DEMO_PTL_001',
  isDefault: false,
});

function splitList(text: string): string[] {
  return text
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function openTemplateDrawer(row?: StressTemplateView): void {
  templateError.value = null;
  if (row) {
    templateEditingId.value = row.id ?? null;
    templateForm.templateCode = row.templateCode;
    templateForm.templateName = row.templateName;
    templateForm.scenarioIdsText = (row.scenarioIds ?? []).join(',');
    templateForm.outputIndicatorsText = (row.outputIndicators ?? []).join(',');
    templateForm.portIdsText = (row.portIds ?? []).join(',');
    templateForm.isDefault = Boolean(row.isDefault);
  } else {
    templateEditingId.value = null;
    templateForm.templateCode = '';
    templateForm.templateName = '';
    templateForm.scenarioIdsText = '101';
    templateForm.outputIndicatorsText = 'NET_VALUE_FALL_AMT,NET_VALUE_FALL_RATE';
    templateForm.portIdsText = 'DEMO_PTL_001';
    templateForm.isDefault = false;
  }
  templateDrawerVisible.value = true;
}

async function submitTemplate(): Promise<void> {
  templateError.value = null;
  if (!templateForm.templateCode.trim() || !templateForm.templateName.trim()) {
    templateError.value = '模板编码与模板名称不能为空';
    return;
  }
  const scenarioIds = splitList(templateForm.scenarioIdsText)
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item));
  const payload = {
    templateCode: templateForm.templateCode.trim(),
    templateName: templateForm.templateName.trim(),
    scenarioIds,
    outputIndicators: splitList(templateForm.outputIndicatorsText),
    portIds: splitList(templateForm.portIdsText),
    isDefault: templateForm.isDefault,
  };
  templateSaving.value = true;
  try {
    if (templateEditingId.value !== null) {
      await updateStressTemplate(templateEditingId.value, payload);
      notice.value = `压测模板已更新：${payload.templateCode}`;
    } else {
      await createStressTemplate(payload);
      notice.value = `压测模板已创建：${payload.templateCode}`;
    }
    templateDrawerVisible.value = false;
    await loadTemplates();
  } catch (err) {
    templateError.value = describeError(err).message;
  } finally {
    templateSaving.value = false;
  }
}

async function removeTemplate(row: StressTemplateView): Promise<void> {
  if (row.id === undefined) {
    return;
  }
  error.value = null;
  try {
    await deleteStressTemplate(row.id);
    notice.value = `压测模板已删除：${row.templateCode}`;
    await loadTemplates();
  } catch (err) {
    error.value = describeError(err).message;
  }
}

// ------------------------------------------------------------------ liquidity form

const liquidityDrawerVisible = ref(false);
const liquidityEditingId = ref<number | null>(null);
const liquiditySaving = ref(false);
const liquidityError = ref<string | null>(null);
const liquidityForm = reactive({
  assetClass: '',
  termBucket: '',
  conversionCoeff: '0.95',
  redemptionShockRate: '0.10',
  effectiveDate: '2026-12-30',
});

function openLiquidityDrawer(row?: LiquidityCoeffView): void {
  liquidityError.value = null;
  if (row) {
    liquidityEditingId.value = row.id ?? null;
    liquidityForm.assetClass = row.assetClass;
    liquidityForm.termBucket = row.termBucket;
    liquidityForm.conversionCoeff = String(row.conversionCoeff);
    liquidityForm.redemptionShockRate = String(row.redemptionShockRate);
    liquidityForm.effectiveDate = row.effectiveDate;
  } else {
    liquidityEditingId.value = null;
    liquidityForm.assetClass = '';
    liquidityForm.termBucket = '';
    liquidityForm.conversionCoeff = '0.95';
    liquidityForm.redemptionShockRate = '0.10';
    liquidityForm.effectiveDate = '2026-12-30';
  }
  liquidityDrawerVisible.value = true;
}

async function submitLiquidity(): Promise<void> {
  liquidityError.value = null;
  if (!liquidityForm.assetClass.trim() || !liquidityForm.termBucket.trim()) {
    liquidityError.value = '资产大类与期限档位不能为空';
    return;
  }
  const payload = {
    assetClass: liquidityForm.assetClass.trim(),
    termBucket: liquidityForm.termBucket.trim(),
    conversionCoeff: liquidityForm.conversionCoeff.trim(),
    redemptionShockRate: liquidityForm.redemptionShockRate.trim(),
    effectiveDate: liquidityForm.effectiveDate.trim(),
  };
  liquiditySaving.value = true;
  try {
    if (liquidityEditingId.value !== null) {
      await updateLiquidityCoeff(liquidityEditingId.value, payload);
      notice.value = `流动性系数已更新：${payload.assetClass}/${payload.termBucket}`;
    } else {
      await createLiquidityCoeff(payload);
      notice.value = `流动性系数已创建：${payload.assetClass}/${payload.termBucket}`;
    }
    liquidityDrawerVisible.value = false;
    await loadLiquidity();
  } catch (err) {
    liquidityError.value = describeError(err).message;
  } finally {
    liquiditySaving.value = false;
  }
}

async function removeLiquidity(row: LiquidityCoeffView): Promise<void> {
  if (row.id === undefined) {
    return;
  }
  error.value = null;
  try {
    await deleteLiquidityCoeff(row.id);
    notice.value = `流动性系数已删除：${row.assetClass}/${row.termBucket}`;
    await loadLiquidity();
  } catch (err) {
    error.value = describeError(err).message;
  }
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <section class="st-config-page" data-testid="stresstest-config-page">
    <header class="st-page__header">
      <div>
        <h2 class="st-page__title">压力测试配置</h2>
        <p class="st-page__subtitle">
          压测情景、模板与流动性折算系数配置（MySQL 新标准 st_* 表，支持冲击参数表单编辑）
        </p>
      </div>
      <div class="st-page__actions">
        <button
          v-if="activeTab === 'scenarios'"
          type="button"
          class="portal-button portal-button--small portal-button--primary"
          data-testid="new-scenario-button"
          @click="openScenarioDrawer()"
        >
          新建情景
        </button>
        <button
          v-if="activeTab === 'templates'"
          type="button"
          class="portal-button portal-button--small portal-button--primary"
          data-testid="new-template-button"
          @click="openTemplateDrawer()"
        >
          新建模板
        </button>
        <button
          v-if="activeTab === 'liquidity'"
          type="button"
          class="portal-button portal-button--small portal-button--primary"
          data-testid="new-liquidity-button"
          @click="openLiquidityDrawer()"
        >
          新建流动性系数
        </button>
      </div>
    </header>

    <QueryFilterBar
      title="配置筛选"
      :loading="loading"
      :active-count="keyword.trim() ? 1 : 0"
      @search="onSearch"
      @reset="onReset"
    >
      <label class="st-filter-field">
        <span>关键字</span>
        <input
          v-model="keyword"
          class="portal-input st-filter-input"
          type="text"
          placeholder="编码 / 名称 / 类型"
          data-testid="config-keyword"
          @keyup.enter="onSearch"
        />
      </label>
    </QueryFilterBar>

    <div v-if="notice" class="portal-alert portal-alert--success" data-testid="config-notice">
      {{ notice }}
    </div>
    <div v-if="error" class="portal-alert portal-alert--error" data-testid="config-error">
      {{ error }}
    </div>

    <div class="st-tabs">
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'scenarios' }"
        data-testid="tab-config-scenarios"
        @click="switchTab('scenarios')"
      >
        压测情景
      </button>
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'templates' }"
        data-testid="tab-config-templates"
        @click="switchTab('templates')"
      >
        压测模板
      </button>
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'liquidity' }"
        data-testid="tab-config-liquidity"
        @click="switchTab('liquidity')"
      >
        流动性折算系数
      </button>
    </div>

    <div v-show="activeTab === 'scenarios'" data-testid="config-scenarios-table">
      <FinanceTable
        :columns="scenarioColumns"
        :data="filteredScenarios"
        row-key="scenarioCode"
        table-id="stresstest-scenarios"
        :loading="loading"
        :height="380"
        :preference-loader="scenarioPreference.preferenceLoader"
        :preference-saver="scenarioPreference.preferenceSaver"
      >
        <template #cell-actions="{ row }">
          <div class="st-row-actions">
            <button
              type="button"
              class="portal-button portal-button--small"
              :data-testid="`edit-scenario-${row.scenarioCode}`"
              @click.stop="openScenarioDrawer(row)"
            >
              编辑
            </button>
            <button
              type="button"
              class="portal-button portal-button--small portal-button--danger"
              :data-testid="`delete-scenario-${row.scenarioCode}`"
              @click.stop="removeScenario(row)"
            >
              删除
            </button>
          </div>
        </template>
      </FinanceTable>
    </div>

    <div v-show="activeTab === 'templates'" data-testid="config-templates-table">
      <FinanceTable
        :columns="templateColumns"
        :data="filteredTemplates"
        row-key="templateCode"
        table-id="stresstest-templates"
        :loading="loading"
        :height="380"
        :preference-loader="templatePreference.preferenceLoader"
        :preference-saver="templatePreference.preferenceSaver"
      >
        <template #cell-actions="{ row }">
          <div class="st-row-actions">
            <button
              type="button"
              class="portal-button portal-button--small"
              :data-testid="`edit-template-${row.templateCode}`"
              @click.stop="openTemplateDrawer(row)"
            >
              编辑
            </button>
            <button
              type="button"
              class="portal-button portal-button--small portal-button--danger"
              :data-testid="`delete-template-${row.templateCode}`"
              @click.stop="removeTemplate(row)"
            >
              删除
            </button>
          </div>
        </template>
      </FinanceTable>
    </div>

    <div v-show="activeTab === 'liquidity'" data-testid="config-liquidity-table">
      <FinanceTable
        :columns="liquidityColumns"
        :data="filteredLiquidity"
        row-key="id"
        table-id="stresstest-liquidity-coeffs"
        :loading="loading"
        :height="380"
        :preference-loader="liquidityPreference.preferenceLoader"
        :preference-saver="liquidityPreference.preferenceSaver"
      >
        <template #cell-actions="{ row }">
          <div class="st-row-actions">
            <button
              type="button"
              class="portal-button portal-button--small"
              :data-testid="`edit-liquidity-${row.id}`"
              @click.stop="openLiquidityDrawer(row)"
            >
              编辑
            </button>
            <button
              type="button"
              class="portal-button portal-button--small portal-button--danger"
              :data-testid="`delete-liquidity-${row.id}`"
              @click.stop="removeLiquidity(row)"
            >
              删除
            </button>
          </div>
        </template>
      </FinanceTable>
    </div>

    <div
      v-if="scenarioDrawerVisible"
      class="portal-drawer-overlay"
      data-testid="scenario-overlay"
      @click.self="scenarioDrawerVisible = false"
    >
      <aside class="portal-drawer" data-testid="scenario-drawer">
        <div class="portal-drawer__header">
          <h3>{{ scenarioEditingId !== null ? '编辑压测情景' : '新建压测情景' }}</h3>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-scenario"
            @click="scenarioDrawerVisible = false"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div v-if="scenarioError" class="portal-alert portal-alert--error" data-testid="scenario-error">
            {{ scenarioError }}
          </div>
          <div class="st-form-card" data-testid="scenario-basic-card">
            <div class="st-form-card__title">情景基础信息</div>
            <div class="st-form-grid">
              <label class="st-filter-field">
                <span>情景编码</span>
                <input
                  v-model="scenarioForm.scenarioCode"
                  class="portal-input"
                  type="text"
                  data-testid="scenario-code"
                />
              </label>
              <label class="st-filter-field">
                <span>情景名称</span>
                <input
                  v-model="scenarioForm.scenarioName"
                  class="portal-input"
                  type="text"
                  data-testid="scenario-name"
                />
              </label>
              <label class="st-filter-field">
                <span>情景类型</span>
                <select
                  v-model="scenarioForm.scenarioType"
                  class="portal-input"
                  data-testid="scenario-type"
                >
                  <option v-for="item in scenarioTypes" :key="item.value" :value="item.value">
                    {{ item.label }}（{{ item.value }}）
                  </option>
                </select>
              </label>
              <label class="st-filter-field">
                <span>状态</span>
                <select v-model="scenarioForm.status" class="portal-input" data-testid="scenario-status">
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </label>
            </div>
          </div>
          <div class="st-form-card" data-testid="scenario-shock-card">
            <div class="st-form-card__title">冲击参数</div>
            <div class="st-form-card__hint">
              当前冲击维度：{{ shockKeyForType(scenarioForm.scenarioType) }}（单位：{{
                shockUnitForType(scenarioForm.scenarioType)
              }}）
            </div>
            <div class="st-form-grid">
              <label class="st-filter-field">
                <span>冲击参数（{{ shockUnitForType(scenarioForm.scenarioType) }}）</span>
                <input
                  v-model="scenarioForm.shockValue"
                  class="portal-input"
                  type="number"
                  data-testid="scenario-shock-value"
                />
              </label>
            </div>
          </div>
          <div class="st-form-actions">
            <button
              type="button"
              class="portal-button portal-button--primary portal-button--small"
              :disabled="scenarioSaving"
              data-testid="save-scenario"
              @click="submitScenario"
            >
              {{ scenarioSaving ? '保存中…' : '保存情景' }}
            </button>
          </div>
        </div>
      </aside>
    </div>

    <div
      v-if="templateDrawerVisible"
      class="portal-drawer-overlay"
      data-testid="template-overlay"
      @click.self="templateDrawerVisible = false"
    >
      <aside class="portal-drawer" data-testid="template-drawer">
        <div class="portal-drawer__header">
          <h3>{{ templateEditingId !== null ? '编辑压测模板' : '新建压测模板' }}</h3>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-template"
            @click="templateDrawerVisible = false"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div v-if="templateError" class="portal-alert portal-alert--error" data-testid="template-error">
            {{ templateError }}
          </div>
          <div class="st-form-card" data-testid="template-basic-card">
            <div class="st-form-card__title">模板基础信息</div>
            <div class="st-form-grid">
              <label class="st-filter-field">
                <span>模板编码</span>
                <input
                  v-model="templateForm.templateCode"
                  class="portal-input"
                  type="text"
                  data-testid="template-code"
                />
              </label>
              <label class="st-filter-field">
                <span>模板名称</span>
                <input
                  v-model="templateForm.templateName"
                  class="portal-input"
                  type="text"
                  data-testid="template-name"
                />
              </label>
              <label class="st-filter-field st-checkbox-field">
                <span>设为默认模板</span>
                <input
                  v-model="templateForm.isDefault"
                  type="checkbox"
                  data-testid="template-default"
                />
              </label>
            </div>
          </div>
          <div class="st-form-card" data-testid="template-scope-card">
            <div class="st-form-card__title">情景绑定与组合范围</div>
            <div class="st-form-grid">
              <label class="st-filter-field">
                <span>绑定情景 ID（逗号分隔）</span>
                <input
                  v-model="templateForm.scenarioIdsText"
                  class="portal-input"
                  type="text"
                  data-testid="template-scenario-ids"
                />
              </label>
              <label class="st-filter-field">
                <span>组合范围（逗号分隔）</span>
                <input
                  v-model="templateForm.portIdsText"
                  class="portal-input"
                  type="text"
                  data-testid="template-port-ids"
                />
              </label>
            </div>
          </div>
          <div class="st-form-card" data-testid="template-output-card">
            <div class="st-form-card__title">输出指标</div>
            <div class="st-form-grid">
              <label class="st-filter-field">
                <span>输出指标（逗号分隔）</span>
                <input
                  v-model="templateForm.outputIndicatorsText"
                  class="portal-input"
                  type="text"
                  data-testid="template-indicators"
                />
              </label>
            </div>
          </div>
          <div class="st-form-actions">
            <button
              type="button"
              class="portal-button portal-button--primary portal-button--small"
              :disabled="templateSaving"
              data-testid="save-template"
              @click="submitTemplate"
            >
              {{ templateSaving ? '保存中…' : '保存模板' }}
            </button>
          </div>
        </div>
      </aside>
    </div>

    <div
      v-if="liquidityDrawerVisible"
      class="portal-drawer-overlay"
      data-testid="liquidity-overlay"
      @click.self="liquidityDrawerVisible = false"
    >
      <aside class="portal-drawer" data-testid="liquidity-drawer">
        <div class="portal-drawer__header">
          <h3>{{ liquidityEditingId !== null ? '编辑流动性折算系数' : '新建流动性折算系数' }}</h3>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-liquidity"
            @click="liquidityDrawerVisible = false"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div v-if="liquidityError" class="portal-alert portal-alert--error" data-testid="liquidity-error">
            {{ liquidityError }}
          </div>
          <div class="st-form-card" data-testid="liquidity-asset-card">
            <div class="st-form-card__title">资产分类</div>
            <div class="st-form-grid">
              <label class="st-filter-field">
                <span>资产大类</span>
                <input
                  v-model="liquidityForm.assetClass"
                  class="portal-input"
                  type="text"
                  data-testid="liquidity-asset-class"
                />
              </label>
              <label class="st-filter-field">
                <span>期限档位</span>
                <input
                  v-model="liquidityForm.termBucket"
                  class="portal-input"
                  type="text"
                  data-testid="liquidity-term-bucket"
                />
              </label>
            </div>
          </div>
          <div class="st-form-card" data-testid="liquidity-param-card">
            <div class="st-form-card__title">折算与冲击参数</div>
            <div class="st-form-grid">
              <label class="st-filter-field">
                <span>折算系数</span>
                <input
                  v-model="liquidityForm.conversionCoeff"
                  class="portal-input"
                  type="text"
                  data-testid="liquidity-conversion-coeff"
                />
              </label>
              <label class="st-filter-field">
                <span>赎回冲击率</span>
                <input
                  v-model="liquidityForm.redemptionShockRate"
                  class="portal-input"
                  type="text"
                  data-testid="liquidity-redemption-rate"
                />
              </label>
              <label class="st-filter-field">
                <span>生效日期</span>
                <input
                  v-model="liquidityForm.effectiveDate"
                  class="portal-input"
                  type="date"
                  data-testid="liquidity-effective-date"
                />
              </label>
            </div>
          </div>
          <div class="st-form-actions">
            <button
              type="button"
              class="portal-button portal-button--primary portal-button--small"
              :disabled="liquiditySaving"
              data-testid="save-liquidity"
              @click="submitLiquidity"
            >
              {{ liquiditySaving ? '保存中…' : '保存系数' }}
            </button>
          </div>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.st-config-page {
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

.st-tabs {
  display: flex;
  gap: 8px;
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

.st-form-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface-muted);
}

.st-form-card + .st-form-card {
  margin-top: 10px;
}

.st-form-card__title {
  color: var(--fin-text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.st-form-card__hint {
  color: var(--fin-text-disabled);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.st-form-card .portal-field {
  margin-bottom: 0;
}

.st-checkbox-field {
  justify-content: flex-end;
}

.st-form-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
