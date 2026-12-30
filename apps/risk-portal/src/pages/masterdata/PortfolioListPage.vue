<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  DetailDrawer,
  FinanceTable,
  ImportExportBar,
  KpiMetricStrip,
  QueryFilterBar,
  useTablePreference,
  type DetailDrawerSection,
  type FinanceTableColumn,
  type KpiMetricItem,
  type StatusTagType,
} from '@risk-platform/shared-ui';
import {
  createPortfolio,
  deletePortfolio,
  describeError,
  downloadPortfolioImportTemplate,
  importPortfolios,
  listPortfolios,
  submitPyExport,
  updatePortfolio,
  type ErrorDisplay,
  type PortfolioRequest,
  type PortfolioView,
} from '../../api/masterdataApi';
import { authStore } from '../../stores/authStore';

const tablePreference = useTablePreference('md-portfolios');

const keyword = ref('');
const bizDate = ref('');
const page = ref(1);
const pageSize = ref(20);
const total = ref(0);
const rows = ref<PortfolioView[]>([]);
const loading = ref(false);
const loadError = ref<string | null>(null);

const integrationEnabled = computed(() => authStore.isModuleEnabled('integration'));

const detailVisible = ref(false);
const detailRow = ref<PortfolioView | null>(null);

function riskScore(level: string | null | undefined): number {
  const matched = /\d+/.exec(level ?? '');
  return matched ? Number(matched[0]) : 0;
}

const highRiskCount = computed(() => rows.value.filter((row) => riskScore(row.riskLevel) >= 3).length);

const kpiItems = computed<KpiMetricItem[]>(() => {
  const types = new Set(rows.value.map((row) => row.portType).filter(Boolean));
  const managerNames = new Set(
    rows.value
      .flatMap((row) => String(row.managers ?? '').split(/[,，、/]/))
      .map((name) => name.trim())
      .filter(Boolean),
  );
  return [
    {
      key: 'total',
      title: '组合总数',
      value: total.value,
      unit: '只',
      hint: '当前筛选条件',
      tone: 'primary',
    },
    {
      key: 'page',
      title: '本页组合',
      value: rows.value.length,
      unit: '只',
      hint: `第 ${page.value} 页`,
    },
    {
      key: 'types',
      title: '组合类型',
      value: types.size,
      unit: '类',
      hint: '本页覆盖类型',
    },
    {
      key: 'managers',
      title: '在管基金经理',
      value: managerNames.size,
      unit: '人',
      hint: '本页去重统计',
    },
    {
      key: 'highRisk',
      title: '中高风险组合',
      value: highRiskCount.value,
      unit: '只',
      hint: 'PR3 及以上',
      tone: highRiskCount.value > 0 ? 'warning' : 'default',
    },
  ];
});

const detailStatusType = computed<StatusTagType>(() => {
  const score = riskScore(detailRow.value?.riskLevel);
  if (score >= 4) {
    return 'danger';
  }
  if (score === 3) {
    return 'warning';
  }
  if (score > 0) {
    return 'success';
  }
  return 'info';
});

const detailSections = computed<DetailDrawerSection[]>(() => {
  const row = detailRow.value;
  if (!row) {
    return [];
  }
  return [
    {
      key: 'basic',
      title: '基础属性',
      fields: [
        { label: '组合代码', value: row.portId },
        { label: '组合名称', value: row.portName ?? '-' },
        { label: '组合类型', value: row.portType ?? '-' },
        { label: '投资类型', value: row.investType ?? '-' },
        { label: '币种', value: row.ccy ?? '-' },
        { label: '风险等级', value: row.riskLevel ?? '-' },
        { label: '基金经理', value: row.managers ?? '-' },
        { label: '助理经理', value: joinList(row.assistManagers) || '-' },
        { label: '成立日期', value: row.startDate ?? '-' },
        { label: '到期日期', value: row.endDate ?? '-' },
        { label: '估值日期', value: row.vdate ?? '-' },
        { label: '约定基准', value: row.conBenchmark ?? '-' },
        { label: '初始净资产', value: row.initNetAsset ?? '-' },
        { label: '托管/SPV', value: row.spvInRategy ?? '-' },
      ],
    },
  ];
});

function openDetail(row: PortfolioView): void {
  detailRow.value = row;
  detailVisible.value = true;
}

interface PortfolioForm {
  portId: string;
  portName: string;
  portRe: string;
  ccy: string;
  investType: string;
  portType: string;
  managers: string;
  riskLevel: string;
  startDate: string;
  endDate: string;
  vdate: string;
  mdate: string;
  conBenchmark: string;
  initNetAsset: string;
  agencyText: string;
  saleAreaText: string;
  assistManagersText: string;
  caledarType: string;
  spvInRategy: string;
}

function emptyForm(): PortfolioForm {
  return {
    portId: '',
    portName: '',
    portRe: '',
    ccy: 'CNY',
    investType: '',
    portType: '',
    managers: '',
    riskLevel: '',
    startDate: '',
    endDate: '',
    vdate: '',
    mdate: '',
    conBenchmark: '',
    initNetAsset: '',
    agencyText: '',
    saleAreaText: '',
    assistManagersText: '',
    caledarType: '',
    spvInRategy: '',
  };
}

const form = reactive<PortfolioForm>(emptyForm());
const drawerVisible = ref(false);
const editingPortId = ref<string | null>(null);
const saving = ref(false);
const formError = ref<string | null>(null);

const deleteTarget = ref<PortfolioView | null>(null);
const deleting = ref(false);
const deleteError = ref<ErrorDisplay | null>(null);

function joinList(values: string[] | null | undefined): string {
  return Array.isArray(values) ? values.join(',') : '';
}

function splitList(value: string): string[] {
  return value
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

const columns: FinanceTableColumn<PortfolioView>[] = [
  { key: 'portId', title: '组合代码', width: 140, fixed: 'left', sortable: true },
  { key: 'portName', title: '组合名称', width: 200 },
  { key: 'portType', title: '组合类型', width: 110 },
  { key: 'investType', title: '投资类型', width: 110 },
  { key: 'ccy', title: '币种', width: 80 },
  { key: 'riskLevel', title: '风险等级', width: 100 },
  { key: 'managers', title: '基金经理', width: 140 },
  { key: 'startDate', title: '成立日期', width: 120 },
  { key: 'endDate', title: '到期日期', width: 120 },
  { key: 'conBenchmark', title: '约定基准', width: 160 },
  { key: 'actions', title: '操作', width: 150, fixed: 'right', sortable: false },
];

async function loadPortfolios(): Promise<void> {
  loading.value = true;
  loadError.value = null;
  try {
    const result = await listPortfolios({
      keyword: keyword.value.trim() || undefined,
      bizDate: bizDate.value || undefined,
      page: page.value,
      pageSize: pageSize.value,
    });
    rows.value = result.items ?? [];
    total.value = result.total ?? 0;
  } catch (error) {
    rows.value = [];
    total.value = 0;
    loadError.value = describeError(error).message;
  } finally {
    loading.value = false;
  }
}

function onSearch(): void {
  page.value = 1;
  void loadPortfolios();
}

function onReset(): void {
  keyword.value = '';
  bizDate.value = '';
  page.value = 1;
  void loadPortfolios();
}

function goPage(next: number): void {
  const maxPage = Math.max(1, Math.ceil(total.value / pageSize.value));
  const target = Math.min(Math.max(1, next), maxPage);
  if (target === page.value) {
    return;
  }
  page.value = target;
  void loadPortfolios();
}

function openCreate(): void {
  Object.assign(form, emptyForm());
  editingPortId.value = null;
  formError.value = null;
  drawerVisible.value = true;
}

function openEdit(row: PortfolioView): void {
  Object.assign(form, emptyForm(), {
    portId: row.portId ?? '',
    portName: row.portName ?? '',
    portRe: row.portRe ?? '',
    ccy: row.ccy ?? '',
    investType: row.investType ?? '',
    portType: row.portType ?? '',
    managers: row.managers ?? '',
    riskLevel: row.riskLevel ?? '',
    startDate: row.startDate ?? '',
    endDate: row.endDate ?? '',
    vdate: row.vdate ?? '',
    mdate: row.mdate ?? '',
    conBenchmark: row.conBenchmark ?? '',
    initNetAsset:
      row.initNetAsset === null || row.initNetAsset === undefined ? '' : String(row.initNetAsset),
    agencyText: joinList(row.agency),
    saleAreaText: joinList(row.saleArea),
    assistManagersText: joinList(row.assistManagers),
    caledarType: row.caledarType ?? '',
    spvInRategy: row.spvInRategy ?? '',
  });
  editingPortId.value = row.portId;
  formError.value = null;
  drawerVisible.value = true;
}

function buildPayload(): PortfolioRequest {
  const payload: PortfolioRequest = {
    portId: form.portId.trim(),
    portName: form.portName.trim(),
    portRe: form.portRe.trim() || undefined,
    ccy: form.ccy.trim() || undefined,
    investType: form.investType.trim() || undefined,
    portType: form.portType.trim() || undefined,
    managers: form.managers.trim() || undefined,
    riskLevel: form.riskLevel.trim() || undefined,
    startDate: form.startDate || undefined,
    endDate: form.endDate || undefined,
    vdate: form.vdate || undefined,
    mdate: form.mdate || undefined,
    conBenchmark: form.conBenchmark.trim() || undefined,
    agency: splitList(form.agencyText),
    saleArea: splitList(form.saleAreaText),
    assistManagers: splitList(form.assistManagersText),
    caledarType: form.caledarType.trim() || undefined,
    spvInRategy: form.spvInRategy.trim() || undefined,
  };
  if (form.initNetAsset.trim()) {
    payload.initNetAsset = form.initNetAsset.trim();
  }
  return payload;
}

async function submitForm(): Promise<void> {
  formError.value = null;
  if (!form.portId.trim() || !form.portName.trim()) {
    formError.value = '组合代码与组合名称不能为空';
    return;
  }
  saving.value = true;
  try {
    const payload = buildPayload();
    if (editingPortId.value) {
      await updatePortfolio(editingPortId.value, payload);
    } else {
      await createPortfolio(payload);
    }
    drawerVisible.value = false;
    await loadPortfolios();
  } catch (error) {
    formError.value = describeError(error).message;
  } finally {
    saving.value = false;
  }
}

function askDelete(row: PortfolioView): void {
  deleteError.value = null;
  deleteTarget.value = row;
}

function cancelDelete(): void {
  deleteTarget.value = null;
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value;
  if (!target) {
    return;
  }
  deleting.value = true;
  deleteError.value = null;
  try {
    await deletePortfolio(target.portId, bizDate.value || undefined);
    deleteTarget.value = null;
    await loadPortfolios();
  } catch (error) {
    deleteError.value = describeError(error);
  } finally {
    deleting.value = false;
  }
}

function reloadImported(): void {
  page.value = 1;
  void loadPortfolios();
}

onMounted(() => {
  void loadPortfolios();
});
</script>

<template>
  <section class="md-page" data-testid="portfolio-list-page">
    <header class="md-page__header">
      <div>
        <h2 class="md-page__title">组合主数据</h2>
        <p class="md-page__subtitle">组合基础信息 SSOT，支持筛选、维护、导入与异步导出。</p>
      </div>
      <div class="md-page__header-actions">
        <button
          type="button"
          class="portal-button portal-button--primary portal-button--small"
          data-testid="create-portfolio-button"
          @click="openCreate"
        >
          新增组合
        </button>
        <ImportExportBar
          :integration-enabled="integrationEnabled"
          :template-handler="downloadPortfolioImportTemplate"
          :upload-handler="importPortfolios"
          :export-handler="
            () =>
              submitPyExport({
                resource: 'portfolioList',
                exportName: '组合主数据导出',
                fileType: 'xlsx',
                paramMaps: {
                  keyword: keyword || undefined,
                  bizDate: bizDate || undefined,
                },
              })
          "
          @imported="reloadImported"
        />
      </div>
    </header>

    <KpiMetricStrip
      class="md-kpi"
      :items="kpiItems"
      :loading="loading"
      :selectable="false"
      data-testid="portfolio-kpi-strip"
    />

    <QueryFilterBar :loading="loading" :active-count="keyword || bizDate ? 2 : 0" @search="onSearch" @reset="onReset">
      <label class="md-filter-field">
        <span>关键字</span>
        <input
          v-model="keyword"
          class="portal-input md-filter-input"
          type="text"
          placeholder="组合代码 / 名称"
          data-testid="portfolio-keyword"
          @keyup.enter="onSearch"
        />
      </label>
      <label class="md-filter-field">
        <span>业务日期</span>
        <input
          v-model="bizDate"
          class="portal-input md-filter-input"
          type="date"
          data-testid="portfolio-bizdate"
        />
      </label>
    </QueryFilterBar>

    <div
      v-if="loadError"
      class="portal-alert portal-alert--error"
      data-testid="portfolio-load-error"
    >
      {{ loadError }}
    </div>

    <FinanceTable
      :columns="columns"
      :data="rows"
      row-key="portId"
      table-id="md-portfolios"
      :loading="loading"
      :height="460"
      :preference-loader="tablePreference.preferenceLoader"
      :preference-saver="tablePreference.preferenceSaver"
      @row-click="openDetail"
    >
      <template #cell-actions="{ row }">
        <div class="md-row-actions">
          <button
            type="button"
            class="portal-button portal-button--small"
            :data-testid="`edit-portfolio-${row.portId}`"
            @click.stop="openEdit(row)"
          >
            编辑
          </button>
          <button
            type="button"
            class="portal-button portal-button--small portal-button--danger"
            :data-testid="`delete-portfolio-${row.portId}`"
            @click.stop="askDelete(row)"
          >
            删除
          </button>
        </div>
      </template>
    </FinanceTable>

    <div class="md-pager" data-testid="portfolio-pager">
      <span>共 {{ total }} 条，第 {{ page }} 页</span>
      <div class="md-pager__actions">
        <button
          type="button"
          class="portal-button portal-button--small"
          :disabled="page <= 1 || loading"
          data-testid="portfolio-prev-page"
          @click="goPage(page - 1)"
        >
          上一页
        </button>
        <button
          type="button"
          class="portal-button portal-button--small"
          :disabled="page * pageSize >= total || loading"
          data-testid="portfolio-next-page"
          @click="goPage(page + 1)"
        >
          下一页
        </button>
      </div>
    </div>

    <div
      v-if="deleteError"
      class="portal-alert portal-alert--error"
      data-testid="delete-portfolio-error"
    >
      <div data-testid="delete-portfolio-error-message">
        <template v-if="deleteError.code">[{{ deleteError.code }}] </template>{{ deleteError.message }}
      </div>
      <div v-if="deleteError.traceId" data-testid="delete-portfolio-error-trace">
        traceId: {{ deleteError.traceId }}
      </div>
    </div>

    <div
      v-if="deleteTarget"
      class="portal-modal md-inline-modal"
      data-testid="delete-portfolio-dialog"
    >
      <div class="portal-modal__header">
        <h3>确认删除组合</h3>
      </div>
      <p class="portal-muted">
        确认删除组合 <strong>{{ deleteTarget.portId }}</strong>（{{ deleteTarget.portName }}）？删除前会执行所有引用守卫校验。
      </p>
      <div class="portal-modal__footer">
        <button class="portal-button" type="button" @click="cancelDelete">取消</button>
        <button
          class="portal-button portal-button--danger"
          type="button"
          :disabled="deleting"
          data-testid="confirm-delete-portfolio"
          @click="confirmDelete"
        >
          {{ deleting ? '删除中…' : '确认删除' }}
        </button>
      </div>
    </div>

    <DetailDrawer
      :model-value="detailVisible"
      title="组合详情"
      :entity-id="detailRow?.portId ?? ''"
      :subtitle="detailRow?.portName ?? ''"
      :status="detailRow?.riskLevel ?? null"
      :status-label="detailRow?.riskLevel ? `风险等级 ${detailRow.riskLevel}` : ''"
      :status-type="detailStatusType"
      :width="600"
      :sections="detailSections"
      @update:model-value="detailVisible = $event"
    >
      <section class="md-detail-tags" data-testid="portfolio-detail-tags">
        <div class="md-detail-tag-row">
          <span class="md-detail-tag-row__label">代销机构</span>
          <div class="md-detail-tag-row__items">
            <span v-if="!detailRow?.agency?.length" class="md-detail-tag-empty">暂无代销机构</span>
            <span
              v-for="item in detailRow?.agency ?? []"
              :key="`agency-${item}`"
              class="portal-tag"
            >
              {{ item }}
            </span>
          </div>
        </div>
        <div class="md-detail-tag-row">
          <span class="md-detail-tag-row__label">销售区域</span>
          <div class="md-detail-tag-row__items">
            <span v-if="!detailRow?.saleArea?.length" class="md-detail-tag-empty">暂无销售区域</span>
            <span
              v-for="item in detailRow?.saleArea ?? []"
              :key="`sale-${item}`"
              class="portal-tag"
            >
              {{ item }}
            </span>
          </div>
        </div>
      </section>
    </DetailDrawer>

    <div
      v-if="drawerVisible"
      class="portal-drawer-overlay"
      data-testid="portfolio-drawer-overlay"
      @click.self="drawerVisible = false"
    >
      <aside class="portal-drawer" data-testid="portfolio-edit-drawer">
        <div class="portal-drawer__header">
          <h3>{{ editingPortId ? '编辑组合' : '新增组合' }}</h3>
          <button
            class="portal-button portal-button--ghost portal-button--small"
            type="button"
            @click="drawerVisible = false"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div class="md-form-grid">
            <div class="portal-field">
              <label for="pf-portId">组合代码</label>
              <input
                id="pf-portId"
                v-model="form.portId"
                class="portal-input"
                data-testid="portfolio-form-portId"
                :disabled="Boolean(editingPortId)"
              />
            </div>
            <div class="portal-field">
              <label for="pf-portName">组合名称</label>
              <input
                id="pf-portName"
                v-model="form.portName"
                class="portal-input"
                data-testid="portfolio-form-portName"
              />
            </div>
            <div class="portal-field">
              <label for="pf-portType">组合类型</label>
              <input id="pf-portType" v-model="form.portType" class="portal-input" data-testid="portfolio-form-portType" />
            </div>
            <div class="portal-field">
              <label for="pf-investType">投资类型</label>
              <input id="pf-investType" v-model="form.investType" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="pf-ccy">币种</label>
              <input id="pf-ccy" v-model="form.ccy" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="pf-riskLevel">风险等级</label>
              <input id="pf-riskLevel" v-model="form.riskLevel" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="pf-managers">基金经理</label>
              <input id="pf-managers" v-model="form.managers" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="pf-startDate">成立日期</label>
              <input id="pf-startDate" v-model="form.startDate" class="portal-input" type="date" />
            </div>
            <div class="portal-field">
              <label for="pf-endDate">到期日期</label>
              <input id="pf-endDate" v-model="form.endDate" class="portal-input" type="date" />
            </div>
            <div class="portal-field">
              <label for="pf-conBenchmark">约定基准</label>
              <input id="pf-conBenchmark" v-model="form.conBenchmark" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="pf-initNetAsset">初始净资产</label>
              <input id="pf-initNetAsset" v-model="form.initNetAsset" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="pf-agency">代销机构（逗号分隔）</label>
              <input id="pf-agency" v-model="form.agencyText" class="portal-input" data-testid="portfolio-form-agency" />
            </div>
            <div class="portal-field">
              <label for="pf-saleArea">销售区域（逗号分隔）</label>
              <input id="pf-saleArea" v-model="form.saleAreaText" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="pf-assistManagers">助理经理（逗号分隔）</label>
              <input id="pf-assistManagers" v-model="form.assistManagersText" class="portal-input" />
            </div>
          </div>
          <div v-if="formError" class="portal-alert portal-alert--error" data-testid="portfolio-form-error">
            {{ formError }}
          </div>
        </div>
        <div class="portal-drawer__footer">
          <span class="portal-muted">保存后事务提交触发领域事件与缓存 L1 精准失效</span>
          <div class="portal-row">
            <button class="portal-button" type="button" @click="drawerVisible = false">取消</button>
            <button
              class="portal-button portal-button--primary"
              type="button"
              :disabled="saving"
              data-testid="save-portfolio-button"
              @click="submitForm"
            >
              {{ saving ? '保存中…' : '保存' }}
            </button>
          </div>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.md-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.md-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.md-page__title {
  margin: 0;
  font-size: 17px;
}

.md-page__subtitle {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.md-page__header-actions {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 8px;
}

.md-filter-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.md-filter-input {
  width: 180px;
  min-width: 180px;
  max-width: 100%;
}

.md-row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.md-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.md-pager__actions {
  display: flex;
  gap: 6px;
}

.md-inline-modal {
  position: fixed;
  inset: 0;
  margin: auto;
  z-index: 1050;
  height: fit-content;
  max-width: 92vw;
}

.md-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.md-form-grid .portal-field {
  margin-bottom: 0;
}

.md-kpi {
  margin-bottom: 2px;
}

.md-detail-tags {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.md-detail-tag-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.md-detail-tag-row__label {
  flex: 0 0 72px;
  color: var(--fin-text-secondary);
  font-size: 12px;
  line-height: 22px;
}

.md-detail-tag-row__items {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.md-detail-tag-empty {
  color: var(--fin-text-disabled);
  font-size: 12px;
  line-height: 22px;
}
</style>
