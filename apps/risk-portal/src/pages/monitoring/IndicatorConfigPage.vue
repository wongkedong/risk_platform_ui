<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import {
  FinanceTable,
  QueryFilterBar,
  StatusTag,
  useDict,
  useTablePreference,
  type FinanceTableColumn,
  type StatusTagType,
} from '@risk-platform/shared-ui';
import {
  bindPortfolioIndicator,
  createIndicator,
  createSpecificAsset,
  describeError,
  listIndicatorParams,
  listIndicators,
  listPortfolioIndicators,
  listPortfolioPackages,
  listSpecificAssets,
  saveIndicatorParams,
  updateIndicator,
  updateSpecificAsset,
  type IndicatorParamView,
  type IndicatorView,
  type PortfolioIndicatorView,
  type PortfolioPackageView,
  type SpecificAssetView,
} from '../../api/monitoringApi';

type TabKey = 'indicators' | 'params' | 'portfolio' | 'specific';

const indicatorPreference = useTablePreference('monitoring-indicators');
const paramPreference = useTablePreference('monitoring-indicator-params');
const portfolioPreference = useTablePreference('monitoring-portfolio-indicators');
const specificPreference = useTablePreference('monitoring-specific-assets');
const { items: indicatorTypeOptions } = useDict('upms', 'IND_TYPE');

const activeTab = ref<TabKey>('indicators');

// ------------------------------------------------------------------ indicator list
const keyword = ref('');
const supType = ref('');
const indType = ref('');
const indicators = ref<IndicatorView[]>([]);
const indicatorLoading = ref(false);
const indicatorError = ref<string | null>(null);

const indicatorDrawerVisible = ref(false);
const editingIndicatorId = ref<string | null>(null);
const indicatorSaving = ref(false);
const indicatorFormError = ref<string | null>(null);
const indicatorForm = reactive({
  indId: '',
  indName: '',
  indType: 'LIQUIDITY',
  expr: '',
  supType: 'SUPERVISION',
  isEnabled: '是',
});

// ------------------------------------------------------------------ params
const paramsLoaded = ref(false);
const params = ref<IndicatorParamView[]>([]);
const paramLoading = ref(false);
const paramError = ref<string | null>(null);
const paramSaving = ref(false);
const paramMessage = ref<string | null>(null);
const paramForm = reactive({
  paraCode: '',
  paraName: '',
  modelCode: '',
  paramDataType: 'DECIMAL',
  content: '',
});

// ------------------------------------------------------------------ portfolio binding
const portfolioLoaded = ref(false);
const portfolioIndicators = ref<PortfolioIndicatorView[]>([]);
const portfolioPackages = ref<PortfolioPackageView[]>([]);
const portfolioLoading = ref(false);
const portfolioError = ref<string | null>(null);
const bindingSaving = ref(false);
const bindingForm = reactive({
  portfolioId: '',
  indId: '',
  portfolioLevel: '单组合',
  startDate: '',
  endDate: '',
});

// ------------------------------------------------------------------ specific assets
const specificLoaded = ref(false);
const specificAssets = ref<SpecificAssetView[]>([]);
const specificKeyword = ref('');
const specificLoading = ref(false);
const specificError = ref<string | null>(null);
const specificSaving = ref(false);
const specificForm = reactive({
  specificId: '',
  branch: '1',
  type1: '',
  type2: '',
  finprodId: '',
  isFlowLimited: 'N',
  isEarlyWithdrawals: 'N',
});
const editingSpecificId = ref<string | null>(null);

const indicatorColumns: FinanceTableColumn<IndicatorView>[] = [
  { key: 'indId', title: '指标编号', width: 150, fixed: 'left', sortable: true },
  { key: 'indName', title: '指标名称', width: 200 },
  { key: 'indType', title: '指标类型', width: 140 },
  { key: 'supType', title: '监督类型', width: 140 },
  { key: 'expr', title: '指标表达式', width: 240 },
  { key: 'isEnabled', title: '启用', width: 80 },
  { key: 'status', title: '状态', width: 90 },
  { key: 'actions', title: '操作', width: 100, fixed: 'right', sortable: false },
];

const paramColumns: FinanceTableColumn<IndicatorParamView>[] = [
  { key: 'paraCode', title: '参数编码', width: 160, fixed: 'left', sortable: true },
  { key: 'paraName', title: '参数名称', width: 200 },
  { key: 'modelCode', title: '模型编码', width: 140 },
  { key: 'paramDataType', title: '数据类型', width: 120 },
  { key: 'isForbid', title: '禁止标识', width: 100 },
  { key: 'actions', title: '操作', width: 100, fixed: 'right', sortable: false },
];

const portfolioColumns: FinanceTableColumn<PortfolioIndicatorView>[] = [
  { key: 'portfolioId', title: '组合代码', width: 160, fixed: 'left', sortable: true },
  { key: 'indId', title: '指标编号', width: 160 },
  { key: 'portfolioLevel', title: '监控层级', width: 140 },
  { key: 'startDate', title: '开始日期', width: 130 },
  { key: 'endDate', title: '结束日期', width: 130 },
];

const specificColumns: FinanceTableColumn<SpecificAssetView>[] = [
  { key: 'specificId', title: '特定资产ID', width: 180, fixed: 'left', sortable: true },
  { key: 'branch', title: '分支序号', width: 100, align: 'right' },
  { key: 'type1', title: '类型1', width: 120 },
  { key: 'type2', title: '类型2', width: 120 },
  { key: 'finprodId', title: '金融产品ID', width: 160 },
  { key: 'isFlowLimited', title: '是否限流', width: 100 },
  { key: 'actions', title: '操作', width: 100, fixed: 'right', sortable: false },
];

function statusTagType(value: string | null | undefined): StatusTagType {
  const normalized = String(value ?? '').trim().toUpperCase();
  if (['E', 'ENABLED', 'ACTIVE', '是', 'SUCCESS'].includes(normalized)) {
    return 'success';
  }
  if (['WARN', 'WARNING'].includes(normalized)) {
    return 'warning';
  }
  if (['FOUL', 'VIOLATION', 'ERROR', 'FAILED'].includes(normalized)) {
    return 'danger';
  }
  return 'info';
}

function enabledLabel(value: string | null | undefined): string {
  return String(value ?? '').trim().toUpperCase() === '是' || String(value ?? '').toUpperCase() === 'Y'
    ? '启用'
    : '停用';
}

async function loadIndicators(): Promise<void> {
  indicatorLoading.value = true;
  indicatorError.value = null;
  try {
    indicators.value = await listIndicators({
      keyword: keyword.value.trim() || undefined,
      supType: supType.value.trim() || undefined,
      indType: indType.value.trim() || undefined,
    });
  } catch (error) {
    indicators.value = [];
    indicatorError.value = describeError(error).message;
  } finally {
    indicatorLoading.value = false;
  }
}

function openCreateIndicator(): void {
  editingIndicatorId.value = null;
  indicatorFormError.value = null;
  Object.assign(indicatorForm, {
    indId: '',
    indName: '',
    indType: 'LIQUIDITY',
    expr: '',
    supType: 'SUPERVISION',
    isEnabled: '是',
  });
  indicatorDrawerVisible.value = true;
}

function openEditIndicator(row: IndicatorView): void {
  editingIndicatorId.value = row.indId;
  indicatorFormError.value = null;
  Object.assign(indicatorForm, {
    indId: row.indId ?? '',
    indName: row.indName ?? '',
    indType: row.indType ?? 'LIQUIDITY',
    expr: row.expr ?? '',
    supType: row.supType ?? 'SUPERVISION',
    isEnabled: row.isEnabled ?? '是',
  });
  indicatorDrawerVisible.value = true;
}

async function submitIndicator(): Promise<void> {
  indicatorFormError.value = null;
  if (!indicatorForm.indId.trim() || !indicatorForm.indName.trim()) {
    indicatorFormError.value = '指标编号与指标名称不能为空';
    return;
  }
  indicatorSaving.value = true;
  try {
    const payload = {
      indId: indicatorForm.indId.trim(),
      indName: indicatorForm.indName.trim(),
      indType: indicatorForm.indType.trim() || 'LIQUIDITY',
      expr: indicatorForm.expr.trim() || 'SELECT 1',
      supType: indicatorForm.supType.trim() || 'SUPERVISION',
      isEnabled: indicatorForm.isEnabled,
    };
    if (editingIndicatorId.value) {
      await updateIndicator(editingIndicatorId.value, payload);
    } else {
      await createIndicator(payload);
    }
    indicatorDrawerVisible.value = false;
    await loadIndicators();
  } catch (error) {
    indicatorFormError.value = describeError(error).message;
  } finally {
    indicatorSaving.value = false;
  }
}

async function loadParams(): Promise<void> {
  paramLoading.value = true;
  paramError.value = null;
  try {
    params.value = await listIndicatorParams();
    paramsLoaded.value = true;
  } catch (error) {
    params.value = [];
    paramError.value = describeError(error).message;
  } finally {
    paramLoading.value = false;
  }
}

function editParam(row: IndicatorParamView): void {
  paramMessage.value = null;
  paramForm.paraCode = row.paraCode ?? '';
  paramForm.paraName = row.paraName ?? '';
  paramForm.modelCode = row.modelCode ?? '';
  paramForm.paramDataType = row.paramDataType ?? 'DECIMAL';
  paramForm.content = row.details?.[0]?.content ?? '';
}

async function submitParam(): Promise<void> {
  paramMessage.value = null;
  if (!paramForm.paraCode.trim()) {
    paramMessage.value = '参数编码不能为空';
    return;
  }
  paramSaving.value = true;
  try {
    await saveIndicatorParams({
      paraCode: paramForm.paraCode.trim(),
      paraName: paramForm.paraName.trim() || paramForm.paraCode.trim(),
      modelCode: paramForm.modelCode.trim() || 'M1',
      paramDataType: paramForm.paramDataType.trim() || 'DECIMAL',
      isForbid: '否',
      details: [
        {
          paraGranularity: '日终',
          paraDisplayType: 'SQL',
          content: paramForm.content,
        },
      ],
    });
    paramMessage.value = '参数保存成功';
    await loadParams();
  } catch (error) {
    paramMessage.value = describeError(error).message;
  } finally {
    paramSaving.value = false;
  }
}

async function loadPortfolio(): Promise<void> {
  portfolioLoading.value = true;
  portfolioError.value = null;
  try {
    const [bindings, packages] = await Promise.all([
      listPortfolioIndicators(),
      listPortfolioPackages(),
    ]);
    portfolioIndicators.value = bindings;
    portfolioPackages.value = packages;
    portfolioLoaded.value = true;
  } catch (error) {
    portfolioIndicators.value = [];
    portfolioPackages.value = [];
    portfolioError.value = describeError(error).message;
  } finally {
    portfolioLoading.value = false;
  }
}

async function submitBinding(): Promise<void> {
  portfolioError.value = null;
  if (!bindingForm.portfolioId.trim() || !bindingForm.indId.trim()) {
    portfolioError.value = '组合代码与指标编号不能为空';
    return;
  }
  bindingSaving.value = true;
  try {
    await bindPortfolioIndicator({
      portfolioId: bindingForm.portfolioId.trim(),
      indId: bindingForm.indId.trim(),
      portfolioLevel: bindingForm.portfolioLevel.trim() || '单组合',
      startDate: bindingForm.startDate || undefined,
      endDate: bindingForm.endDate || undefined,
    });
    await loadPortfolio();
  } catch (error) {
    portfolioError.value = describeError(error).message;
  } finally {
    bindingSaving.value = false;
  }
}

async function loadSpecific(): Promise<void> {
  specificLoading.value = true;
  specificError.value = null;
  try {
    specificAssets.value = await listSpecificAssets({
      keyword: specificKeyword.value.trim() || undefined,
    });
    specificLoaded.value = true;
  } catch (error) {
    specificAssets.value = [];
    specificError.value = describeError(error).message;
  } finally {
    specificLoading.value = false;
  }
}

function resetSpecificForm(): void {
  editingSpecificId.value = null;
  Object.assign(specificForm, {
    specificId: '',
    branch: '1',
    type1: '',
    type2: '',
    finprodId: '',
    isFlowLimited: 'N',
    isEarlyWithdrawals: 'N',
  });
}

function editSpecific(row: SpecificAssetView): void {
  specificError.value = null;
  editingSpecificId.value = row.specificId;
  Object.assign(specificForm, {
    specificId: row.specificId ?? '',
    branch: row.branch === null || row.branch === undefined ? '1' : String(row.branch),
    type1: row.type1 ?? '',
    type2: row.type2 ?? '',
    finprodId: row.finprodId ?? '',
    isFlowLimited: row.isFlowLimited ?? 'N',
    isEarlyWithdrawals: row.isEarlyWithdrawals ?? 'N',
  });
}

async function submitSpecific(): Promise<void> {
  specificError.value = null;
  if (!specificForm.specificId.trim()) {
    specificError.value = '特定资产ID不能为空';
    return;
  }
  specificSaving.value = true;
  try {
    const payload = {
      specificId: specificForm.specificId.trim(),
      branch: Number(specificForm.branch) || 1,
      type1: specificForm.type1.trim() || undefined,
      type2: specificForm.type2.trim() || undefined,
      finprodId: specificForm.finprodId.trim() || undefined,
      isFlowLimited: specificForm.isFlowLimited,
      isEarlyWithdrawals: specificForm.isEarlyWithdrawals,
    };
    if (editingSpecificId.value) {
      await updateSpecificAsset(editingSpecificId.value, payload);
    } else {
      await createSpecificAsset(payload);
    }
    resetSpecificForm();
    await loadSpecific();
  } catch (error) {
    specificError.value = describeError(error).message;
  } finally {
    specificSaving.value = false;
  }
}

function switchTab(tab: TabKey): void {
  activeTab.value = tab;
  if (tab === 'params' && !paramsLoaded.value && !paramLoading.value) {
    void loadParams();
  } else if (tab === 'portfolio' && !portfolioLoaded.value && !portfolioLoading.value) {
    void loadPortfolio();
  } else if (tab === 'specific' && !specificLoaded.value && !specificLoading.value) {
    void loadSpecific();
  }
}

onMounted(() => {
  void loadIndicators();
});
</script>

<template>
  <section class="mon-page" data-testid="indicator-config-page">
    <header class="mon-page__header">
      <div>
        <h2 class="mon-page__title">监督指标配置</h2>
        <p class="mon-page__subtitle">指标定义、参数维护、组合监控点绑定与特定资产分类</p>
      </div>
    </header>

    <nav class="mon-tabs" data-testid="indicator-config-tabs">
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'indicators' }"
        data-testid="tab-indicator-list"
        @click="switchTab('indicators')"
      >
        指标列表
      </button>
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'params' }"
        data-testid="tab-indicator-params"
        @click="switchTab('params')"
      >
        规则与参数维护
      </button>
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'portfolio' }"
        data-testid="tab-portfolio-binding"
        @click="switchTab('portfolio')"
      >
        组合监控点绑定
      </button>
      <button
        type="button"
        class="portal-button portal-button--small"
        :class="{ 'portal-button--primary': activeTab === 'specific' }"
        data-testid="tab-specific-assets"
        @click="switchTab('specific')"
      >
        特定资产维护
      </button>
    </nav>

    <template v-if="activeTab === 'indicators'">
      <QueryFilterBar
        title="指标筛选"
        :loading="indicatorLoading"
        :active-count="[keyword, supType, indType].filter(Boolean).length"
        @search="loadIndicators"
        @reset="
          () => {
            keyword = '';
            supType = '';
            indType = '';
            void loadIndicators();
          }
        "
      >
        <template #toolbar>
          <button
            type="button"
            class="portal-button portal-button--small portal-button--primary"
            data-testid="indicator-create-button"
            @click="openCreateIndicator"
          >
            新增指标
          </button>
        </template>
        <label class="mon-filter-field">
          <span>关键字</span>
          <input
            v-model="keyword"
            class="portal-input mon-filter-input"
            type="text"
            data-testid="indicator-keyword"
            @keyup.enter="loadIndicators"
          />
        </label>
        <label class="mon-filter-field">
          <span>指标类型</span>
          <select v-model="indType" class="portal-input mon-filter-input" data-testid="indicator-type">
            <option value="">全部</option>
            <option v-for="item in indicatorTypeOptions" :key="item.code" :value="item.code">
              {{ item.label }}
            </option>
          </select>
        </label>
        <label class="mon-filter-field">
          <span>监督类型</span>
          <input
            v-model="supType"
            class="portal-input mon-filter-input"
            type="text"
            data-testid="indicator-sup-type"
          />
        </label>
      </QueryFilterBar>

      <div
        v-if="indicatorError"
        class="portal-alert portal-alert--error"
        data-testid="indicator-load-error"
      >
        {{ indicatorError }}
      </div>

      <FinanceTable
        :columns="indicatorColumns"
        :data="indicators"
        row-key="indId"
        table-id="monitoring-indicators"
        :loading="indicatorLoading"
        :height="420"
        :preference-loader="indicatorPreference.preferenceLoader"
        :preference-saver="indicatorPreference.preferenceSaver"
      >
        <template #cell-isEnabled="{ row }">
          <StatusTag
            :value="row.isEnabled"
            :label="enabledLabel(row.isEnabled)"
            :type="statusTagType(row.isEnabled)"
          />
        </template>
        <template #cell-status="{ row }">
          <StatusTag
            :value="row.status"
            :label="row.status ? String(row.status) : '未知'"
            :type="statusTagType(row.status)"
          />
        </template>
        <template #cell-actions="{ row }">
          <button
            type="button"
            class="portal-button portal-button--small"
            :data-testid="`indicator-edit-${row.indId}`"
            @click.stop="openEditIndicator(row)"
          >
            编辑
          </button>
        </template>
      </FinanceTable>

      <div
        v-if="indicatorDrawerVisible"
        class="portal-drawer-overlay"
        data-testid="indicator-drawer-overlay"
        @click.self="indicatorDrawerVisible = false"
      >
        <aside class="portal-drawer" data-testid="indicator-edit-drawer">
          <div class="portal-drawer__header">
            <h3>{{ editingIndicatorId ? '编辑指标' : '新增指标' }}</h3>
            <button
              type="button"
              class="portal-button portal-button--ghost portal-button--small"
              @click="indicatorDrawerVisible = false"
            >
              关闭
            </button>
          </div>
          <div class="portal-drawer__body">
            <div class="portal-field">
              <label>指标编号</label>
              <input
                v-model="indicatorForm.indId"
                class="portal-input"
                data-testid="indicator-form-indId"
                :disabled="Boolean(editingIndicatorId)"
              />
            </div>
            <div class="portal-field">
              <label>指标名称</label>
              <input
                v-model="indicatorForm.indName"
                class="portal-input"
                data-testid="indicator-form-indName"
              />
            </div>
            <div class="portal-field">
              <label>指标类型</label>
              <input
                v-model="indicatorForm.indType"
                class="portal-input"
                data-testid="indicator-form-indType"
              />
            </div>
            <div class="portal-field">
              <label>指标表达式</label>
              <input
                v-model="indicatorForm.expr"
                class="portal-input"
                data-testid="indicator-form-expr"
              />
            </div>
            <div class="portal-field">
              <label>监督类型</label>
              <input
                v-model="indicatorForm.supType"
                class="portal-input"
                data-testid="indicator-form-supType"
              />
            </div>
            <div
              v-if="indicatorFormError"
              class="portal-alert portal-alert--error"
              data-testid="indicator-form-error"
            >
              {{ indicatorFormError }}
            </div>
          </div>
          <div class="portal-drawer__footer">
            <button
              type="button"
              class="portal-button portal-button--primary"
              :disabled="indicatorSaving"
              data-testid="save-indicator-button"
              @click="submitIndicator"
            >
              {{ indicatorSaving ? '保存中…' : '保存' }}
            </button>
          </div>
        </aside>
      </div>
    </template>

    <template v-else-if="activeTab === 'params'">
      <div v-if="paramError" class="portal-alert portal-alert--error" data-testid="param-load-error">
        {{ paramError }}
      </div>
      <div class="mon-split">
        <div class="mon-split__main" data-testid="params-table">
          <FinanceTable
            :columns="paramColumns"
            :data="params"
            row-key="paraCode"
            table-id="monitoring-indicator-params"
            :loading="paramLoading"
            :height="360"
            :preference-loader="paramPreference.preferenceLoader"
            :preference-saver="paramPreference.preferenceSaver"
          >
            <template #cell-actions="{ row }">
              <button
                type="button"
                class="portal-button portal-button--small"
                :data-testid="`param-edit-${row.paraCode}`"
                @click.stop="editParam(row)"
              >
                维护
              </button>
            </template>
          </FinanceTable>
        </div>
        <aside class="mon-form-card">
          <h3 class="mon-card-title">指标参数维护</h3>
          <div class="portal-field">
            <label>参数编码</label>
            <input
              v-model="paramForm.paraCode"
              class="portal-input"
              data-testid="param-form-paraCode"
            />
          </div>
          <div class="portal-field">
            <label>参数名称</label>
            <input
              v-model="paramForm.paraName"
              class="portal-input"
              data-testid="param-form-paraName"
            />
          </div>
          <div class="portal-field">
            <label>模型编码</label>
            <input v-model="paramForm.modelCode" class="portal-input" data-testid="param-form-modelCode" />
          </div>
          <div class="portal-field">
            <label>参数内容 / SQL</label>
            <textarea
              v-model="paramForm.content"
              class="portal-textarea"
              rows="4"
              data-testid="param-form-content"
            />
          </div>
          <div
            v-if="paramMessage"
            class="portal-alert"
            :class="
              paramMessage.includes('成功')
                ? 'portal-alert--success'
                : 'portal-alert--error'
            "
            data-testid="param-form-message"
          >
            {{ paramMessage }}
          </div>
          <button
            type="button"
            class="portal-button portal-button--primary"
            :disabled="paramSaving"
            data-testid="save-param-button"
            @click="submitParam"
          >
            {{ paramSaving ? '保存中…' : '保存参数' }}
          </button>
        </aside>
      </div>
    </template>

    <template v-else-if="activeTab === 'portfolio'">
      <div
        v-if="portfolioError"
        class="portal-alert portal-alert--error"
        data-testid="portfolio-binding-error"
      >
        {{ portfolioError }}
      </div>
      <div class="mon-split">
        <div class="mon-split__main" data-testid="portfolio-indicators-table">
          <FinanceTable
            :columns="portfolioColumns"
            :data="portfolioIndicators"
            row-key="portfolioId"
            table-id="monitoring-portfolio-indicators"
            :loading="portfolioLoading"
            :height="360"
            :preference-loader="portfolioPreference.preferenceLoader"
            :preference-saver="portfolioPreference.preferenceSaver"
          />
        </div>
        <aside class="mon-form-card">
          <h3 class="mon-card-title">绑定组合监控点</h3>
          <div class="portal-field">
            <label>组合代码</label>
            <input
              v-model="bindingForm.portfolioId"
              class="portal-input"
              data-testid="portfolio-form-portfolioId"
            />
          </div>
          <div class="portal-field">
            <label>指标编号</label>
            <input
              v-model="bindingForm.indId"
              class="portal-input"
              data-testid="portfolio-form-indId"
            />
          </div>
          <div class="portal-field">
            <label>监控层级</label>
            <input
              v-model="bindingForm.portfolioLevel"
              class="portal-input"
              data-testid="portfolio-form-level"
            />
          </div>
          <div class="portal-field">
            <label>开始日期</label>
            <input
              v-model="bindingForm.startDate"
              class="portal-input"
              type="date"
              data-testid="portfolio-form-startDate"
            />
          </div>
          <div class="portal-field">
            <label>结束日期</label>
            <input
              v-model="bindingForm.endDate"
              class="portal-input"
              type="date"
              data-testid="portfolio-form-endDate"
            />
          </div>
          <button
            type="button"
            class="portal-button portal-button--primary"
            :disabled="bindingSaving"
            data-testid="bind-portfolio-button"
            @click="submitBinding"
          >
            {{ bindingSaving ? '绑定中…' : '绑定监控点' }}
          </button>

          <div v-if="portfolioPackages.length > 0" class="mon-package-list" data-testid="portfolio-packages">
            <h4 class="mon-card-title">产品包</h4>
            <div v-for="pkg in portfolioPackages" :key="pkg.ptlBagId" class="mon-package-item">
              {{ pkg.ptlBagId }} - {{ pkg.ptlBagName }}
            </div>
          </div>
        </aside>
      </div>
    </template>

    <template v-else>
      <QueryFilterBar
        title="特定资产筛选"
        :loading="specificLoading"
        :active-count="specificKeyword ? 1 : 0"
        @search="loadSpecific"
        @reset="
          () => {
            specificKeyword = '';
            void loadSpecific();
          }
        "
      >
        <template #toolbar>
          <button
            type="button"
            class="portal-button portal-button--small portal-button--primary"
            data-testid="specific-create-button"
            @click="resetSpecificForm"
          >
            重置表单
          </button>
        </template>
        <label class="mon-filter-field">
          <span>关键字</span>
          <input
            v-model="specificKeyword"
            class="portal-input mon-filter-input"
            type="text"
            data-testid="specific-keyword"
            @keyup.enter="loadSpecific"
          />
        </label>
      </QueryFilterBar>

      <div
        v-if="specificError"
        class="portal-alert portal-alert--error"
        data-testid="specific-error"
      >
        {{ specificError }}
      </div>

      <div class="mon-split">
        <div class="mon-split__main" data-testid="specific-assets-table">
          <FinanceTable
            :columns="specificColumns"
            :data="specificAssets"
            row-key="specificId"
            table-id="monitoring-specific-assets"
            :loading="specificLoading"
            :height="360"
            :preference-loader="specificPreference.preferenceLoader"
            :preference-saver="specificPreference.preferenceSaver"
          >
            <template #cell-actions="{ row }">
              <button
                type="button"
                class="portal-button portal-button--small"
                :data-testid="`specific-edit-${row.specificId}`"
                @click.stop="editSpecific(row)"
              >
                编辑
              </button>
            </template>
          </FinanceTable>
        </div>
        <aside class="mon-form-card">
          <h3 class="mon-card-title">{{ editingSpecificId ? '编辑特定资产' : '新增特定资产' }}</h3>
          <div class="portal-field">
            <label>特定资产ID</label>
            <input
              v-model="specificForm.specificId"
              class="portal-input"
              data-testid="specific-form-specificId"
              :disabled="Boolean(editingSpecificId)"
            />
          </div>
          <div class="portal-field">
            <label>分支序号</label>
            <input
              v-model="specificForm.branch"
              class="portal-input"
              type="number"
              data-testid="specific-form-branch"
            />
          </div>
          <div class="portal-field">
            <label>类型1</label>
            <input
              v-model="specificForm.type1"
              class="portal-input"
              data-testid="specific-form-type1"
            />
          </div>
          <div class="portal-field">
            <label>金融产品ID</label>
            <input
              v-model="specificForm.finprodId"
              class="portal-input"
              data-testid="specific-form-finprodId"
            />
          </div>
          <button
            type="button"
            class="portal-button portal-button--primary"
            :disabled="specificSaving"
            data-testid="save-specific-button"
            @click="submitSpecific"
          >
            {{ specificSaving ? '保存中…' : '保存特定资产' }}
          </button>
        </aside>
      </div>
    </template>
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

.mon-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 12px;
  align-items: start;
}

.mon-form-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.mon-form-card .portal-field {
  margin-bottom: 0;
}

.mon-card-title {
  margin: 0 0 4px;
  font-size: 13px;
  font-weight: 600;
}

.mon-package-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}

.mon-package-item {
  padding: 6px 8px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  font-size: 12px;
}

.portal-textarea {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--fin-border-strong);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface);
  color: var(--fin-text);
  font: inherit;
  resize: vertical;
}
</style>
