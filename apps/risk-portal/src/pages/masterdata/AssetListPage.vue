<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  DetailDrawer,
  FinanceTable,
  KpiMetricStrip,
  QueryFilterBar,
  useTablePreference,
  type DetailDrawerSection,
  type FinanceTableColumn,
  type KpiMetricItem,
} from '@risk-platform/shared-ui';
import {
  addAssetRedemption,
  createAsset,
  deleteAsset,
  describeError,
  listAssetRedemptions,
  listAssets,
  updateAsset,
  type AssetRequest,
  type AssetView,
  type ErrorDisplay,
  type RedemptionRow,
} from '../../api/masterdataApi';

const tablePreference = useTablePreference('md-assets');

const keyword = ref('');
const page = ref(1);
const pageSize = ref(20);
const total = ref(0);
const rows = ref<AssetView[]>([]);
const loading = ref(false);
const loadError = ref<string | null>(null);

interface AssetForm {
  secId: string;
  secName: string;
  secAbbr: string;
  secType: string;
  secType2: string;
  ccy: string;
  customerName: string;
  tradeMarket: string;
  riskRating: string;
  startDate: string;
  endDate: string;
  openType: string;
  ouponSpecies: string;
  stoctInvestNature: string;
  chengTouElvel: string;
  chengTouFalg: string;
  colRate: string;
}

function emptyForm(): AssetForm {
  return {
    secId: '',
    secName: '',
    secAbbr: '',
    secType: '',
    secType2: '',
    ccy: 'CNY',
    customerName: '',
    tradeMarket: '',
    riskRating: '',
    startDate: '',
    endDate: '',
    openType: '',
    ouponSpecies: '',
    stoctInvestNature: '',
    chengTouElvel: '',
    chengTouFalg: '',
    colRate: '',
  };
}

const form = reactive<AssetForm>(emptyForm());
const drawerVisible = ref(false);
const editingSecId = ref<string | null>(null);
const saving = ref(false);
const formError = ref<string | null>(null);

const deleteTarget = ref<AssetView | null>(null);
const deleting = ref(false);
const deleteError = ref<ErrorDisplay | null>(null);

const redemptionAsset = ref<AssetView | null>(null);

const assetDetailVisible = ref(false);
const assetDetailRow = ref<AssetView | null>(null);
const assetDetailRedemptions = ref<RedemptionRow[]>([]);
const assetDetailLoading = ref(false);

const kpiItems = computed<KpiMetricItem[]>(() => {
  const types = new Set(rows.value.map((row) => row.secType).filter(Boolean));
  const markets = new Set(rows.value.map((row) => row.tradeMarket).filter(Boolean));
  const ratedCount = rows.value.filter((row) => Boolean(row.riskRating)).length;
  return [
    {
      key: 'total',
      title: '标的总数',
      value: total.value,
      unit: '只',
      hint: '当前筛选条件',
      tone: 'primary',
    },
    {
      key: 'page',
      title: '本页标的',
      value: rows.value.length,
      unit: '只',
      hint: `第 ${page.value} 页`,
    },
    {
      key: 'types',
      title: '标的类型',
      value: types.size,
      unit: '类',
      hint: '本页覆盖类型',
    },
    {
      key: 'markets',
      title: '交易市场',
      value: markets.size,
      unit: '个',
      hint: '本页去重统计',
    },
    {
      key: 'rated',
      title: '已评级标的',
      value: ratedCount,
      unit: '只',
      hint: '含风险评级',
      tone: ratedCount === rows.value.length && rows.value.length > 0 ? 'down' : 'default',
    },
  ];
});

const assetDetailSections = computed<DetailDrawerSection[]>(() => {
  const row = assetDetailRow.value;
  if (!row) {
    return [];
  }
  const firstRedemption = assetDetailRedemptions.value[0];
  return [
    {
      key: 'basic',
      title: '基础属性',
      fields: [
        { label: '标的代码', value: row.secId },
        { label: '标的名称', value: row.secName ?? '-' },
        { label: '标的简称', value: row.secAbbr ?? '-' },
        { label: '标的类型', value: row.secType ?? '-' },
        { label: '二级类型', value: row.secType2 ?? '-' },
        { label: '币种', value: row.ccy ?? '-' },
        { label: '发行人', value: row.customerName ?? '-' },
        { label: '交易市场', value: row.tradeMarket ?? '-' },
        { label: '风险评级', value: row.riskRating ?? '-' },
        { label: '起息日', value: row.startDate ?? '-' },
        { label: '到期日', value: row.endDate ?? '-' },
        { label: '票面利率', value: row.colRate ?? '-' },
        { label: '开放类型', value: row.openType ?? '-' },
        { label: '债券品种', value: row.ouponSpecies ?? '-' },
      ],
    },
    {
      key: 'redemption',
      title: '赎回开放计划',
      fields: [
        { label: '计划条数', value: assetDetailRedemptions.value.length },
        { label: '最近开放类型', value: firstRedemption?.openType ?? '-' },
        { label: '募集开始', value: firstRedemption?.raiseStartDate ?? '-' },
        { label: '募集结束', value: firstRedemption?.raiseEndDate ?? '-' },
        { label: '估值日', value: firstRedemption?.vdate ?? '-' },
        { label: '下次开放日', value: firstRedemption?.tropFundNextOpenDate ?? '-' },
      ],
    },
  ];
});

async function openAssetDetail(row: AssetView): Promise<void> {
  assetDetailRow.value = row;
  assetDetailRedemptions.value = [];
  assetDetailVisible.value = true;
  assetDetailLoading.value = true;
  try {
    assetDetailRedemptions.value = await listAssetRedemptions(row.secId);
  } catch {
    assetDetailRedemptions.value = [];
  } finally {
    assetDetailLoading.value = false;
  }
}
const redemptions = ref<RedemptionRow[]>([]);
const redemptionLoading = ref(false);
const redemptionError = ref<string | null>(null);
const redemptionSaving = ref(false);
const redemptionForm = reactive({
  seqNo: '',
  openType: 'OPEN',
  raiseStartDate: '',
  raiseEndDate: '',
  vdate: '',
  tropFundNextOpenDate: '',
  inputType: 'MANUAL',
});

const columns: FinanceTableColumn<AssetView>[] = [
  { key: 'secId', title: '标的代码', width: 140, fixed: 'left', sortable: true },
  { key: 'secName', title: '标的名称', width: 200 },
  { key: 'secType', title: '标的类型', width: 110 },
  { key: 'secType2', title: '二级类型', width: 110 },
  { key: 'ccy', title: '币种', width: 80 },
  { key: 'customerName', title: '发行人', width: 160 },
  { key: 'tradeMarket', title: '交易市场', width: 120 },
  { key: 'riskRating', title: '风险评级', width: 100 },
  { key: 'startDate', title: '起息日', width: 120 },
  { key: 'endDate', title: '到期日', width: 120 },
  { key: 'colRate', title: '票面利率', width: 110 },
  { key: 'actions', title: '操作', width: 230, fixed: 'right', sortable: false },
];

const redemptionColumns: FinanceTableColumn<RedemptionRow>[] = [
  { key: 'seqNo', title: '序号', width: 100 },
  { key: 'openType', title: '开放类型', width: 110 },
  { key: 'raiseStartDate', title: '募集开始', width: 120 },
  { key: 'raiseEndDate', title: '募集结束', width: 120 },
  { key: 'vdate', title: '估值日', width: 120 },
  { key: 'tropFundNextOpenDate', title: '下次开放日', width: 130 },
  { key: 'inputType', title: '录入方式', width: 110 },
];

async function loadAssets(): Promise<void> {
  loading.value = true;
  loadError.value = null;
  try {
    const result = await listAssets({
      keyword: keyword.value.trim() || undefined,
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
  void loadAssets();
}

function onReset(): void {
  keyword.value = '';
  page.value = 1;
  void loadAssets();
}

function goPage(next: number): void {
  const maxPage = Math.max(1, Math.ceil(total.value / pageSize.value));
  const target = Math.min(Math.max(1, next), maxPage);
  if (target === page.value) {
    return;
  }
  page.value = target;
  void loadAssets();
}

function openCreate(): void {
  Object.assign(form, emptyForm());
  editingSecId.value = null;
  formError.value = null;
  drawerVisible.value = true;
}

function openEdit(row: AssetView): void {
  Object.assign(form, emptyForm(), {
    secId: row.secId ?? '',
    secName: row.secName ?? '',
    secAbbr: row.secAbbr ?? '',
    secType: row.secType ?? '',
    secType2: row.secType2 ?? '',
    ccy: row.ccy ?? '',
    customerName: row.customerName ?? '',
    tradeMarket: row.tradeMarket ?? '',
    riskRating: row.riskRating ?? '',
    startDate: row.startDate ?? '',
    endDate: row.endDate ?? '',
    openType: row.openType ?? '',
    ouponSpecies: row.ouponSpecies ?? '',
    stoctInvestNature: row.stoctInvestNature ?? '',
    chengTouElvel: row.chengTouElvel ?? '',
    chengTouFalg: row.chengTouFalg ?? '',
    colRate: row.colRate === null || row.colRate === undefined ? '' : String(row.colRate),
  });
  editingSecId.value = row.secId;
  formError.value = null;
  drawerVisible.value = true;
}

function buildPayload(): AssetRequest {
  const payload: AssetRequest = {
    secId: form.secId.trim(),
    secName: form.secName.trim(),
    secAbbr: form.secAbbr.trim() || undefined,
    secType: form.secType.trim() || undefined,
    secType2: form.secType2.trim() || undefined,
    ccy: form.ccy.trim() || undefined,
    customerName: form.customerName.trim() || undefined,
    tradeMarket: form.tradeMarket.trim() || undefined,
    riskRating: form.riskRating.trim() || undefined,
    startDate: form.startDate || undefined,
    endDate: form.endDate || undefined,
    openType: form.openType.trim() || undefined,
    ouponSpecies: form.ouponSpecies.trim() || undefined,
    stoctInvestNature: form.stoctInvestNature.trim() || undefined,
    chengTouElvel: form.chengTouElvel.trim() || undefined,
    chengTouFalg: form.chengTouFalg.trim() || undefined,
  };
  if (form.colRate.trim()) {
    payload.colRate = form.colRate.trim();
  }
  return payload;
}

async function submitForm(): Promise<void> {
  formError.value = null;
  if (!form.secId.trim() || !form.secName.trim()) {
    formError.value = '标的代码与标的名称不能为空';
    return;
  }
  saving.value = true;
  try {
    const payload = buildPayload();
    if (editingSecId.value) {
      await updateAsset(editingSecId.value, payload);
    } else {
      await createAsset(payload);
    }
    drawerVisible.value = false;
    await loadAssets();
  } catch (error) {
    formError.value = describeError(error).message;
  } finally {
    saving.value = false;
  }
}

function askDelete(row: AssetView): void {
  deleteError.value = null;
  deleteTarget.value = row;
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value;
  if (!target) {
    return;
  }
  deleting.value = true;
  deleteError.value = null;
  try {
    await deleteAsset(target.secId);
    deleteTarget.value = null;
    await loadAssets();
  } catch (error) {
    deleteError.value = describeError(error);
  } finally {
    deleting.value = false;
  }
}

async function loadRedemptions(secId: string): Promise<void> {
  redemptionLoading.value = true;
  redemptionError.value = null;
  try {
    redemptions.value = await listAssetRedemptions(secId);
  } catch (error) {
    redemptionError.value = describeError(error).message;
    redemptions.value = [];
  } finally {
    redemptionLoading.value = false;
  }
}

function openRedemptions(row: AssetView): void {
  redemptionAsset.value = row;
  Object.assign(redemptionForm, {
    seqNo: '',
    openType: 'OPEN',
    raiseStartDate: '',
    raiseEndDate: '',
    vdate: '',
    tropFundNextOpenDate: '',
    inputType: 'MANUAL',
  });
  void loadRedemptions(row.secId);
}

function closeRedemptions(): void {
  redemptionAsset.value = null;
  redemptions.value = [];
}

async function submitRedemption(): Promise<void> {
  const asset = redemptionAsset.value;
  if (!asset) {
    return;
  }
  if (!redemptionForm.seqNo.trim()) {
    redemptionError.value = '序号不能为空';
    return;
  }
  redemptionSaving.value = true;
  redemptionError.value = null;
  try {
    redemptions.value = await addAssetRedemption(asset.secId, {
      seqNo: redemptionForm.seqNo.trim(),
      openType: redemptionForm.openType.trim() || undefined,
      raiseStartDate: redemptionForm.raiseStartDate || undefined,
      raiseEndDate: redemptionForm.raiseEndDate || undefined,
      vdate: redemptionForm.vdate || undefined,
      tropFundNextOpenDate: redemptionForm.tropFundNextOpenDate || undefined,
      inputType: redemptionForm.inputType.trim() || undefined,
    });
    redemptionForm.seqNo = '';
  } catch (error) {
    redemptionError.value = describeError(error).message;
  } finally {
    redemptionSaving.value = false;
  }
}

onMounted(() => {
  void loadAssets();
});
</script>

<template>
  <section class="md-page" data-testid="asset-list-page">
    <header class="md-page__header">
      <div>
        <h2 class="md-page__title">标的主数据</h2>
        <p class="md-page__subtitle">标的基础信息与赎回开放计划维护。</p>
      </div>
      <button
        type="button"
        class="portal-button portal-button--primary portal-button--small"
        data-testid="create-asset-button"
        @click="openCreate"
      >
        新增标的
      </button>
    </header>

    <KpiMetricStrip
      class="md-kpi"
      :items="kpiItems"
      :loading="loading"
      :selectable="false"
    />

    <QueryFilterBar :loading="loading" :active-count="keyword ? 1 : 0" @search="onSearch" @reset="onReset">
      <label class="md-filter-field">
        <span>关键字</span>
        <input
          v-model="keyword"
          class="portal-input md-filter-input"
          type="text"
          placeholder="标的代码 / 名称"
          data-testid="asset-keyword"
          @keyup.enter="onSearch"
        />
      </label>
    </QueryFilterBar>

    <div v-if="loadError" class="portal-alert portal-alert--error" data-testid="asset-load-error">
      {{ loadError }}
    </div>

    <FinanceTable
      :columns="columns"
      :data="rows"
      row-key="secId"
      table-id="md-assets"
      :loading="loading"
      :height="460"
      :preference-loader="tablePreference.preferenceLoader"
      :preference-saver="tablePreference.preferenceSaver"
      @row-click="openAssetDetail"
    >
      <template #cell-actions="{ row }">
        <div class="md-row-actions">
          <button
            type="button"
            class="portal-button portal-button--small"
            :data-testid="`redemption-asset-${row.secId}`"
            @click.stop="openRedemptions(row)"
          >
            赎回计划
          </button>
          <button
            type="button"
            class="portal-button portal-button--small"
            :data-testid="`edit-asset-${row.secId}`"
            @click.stop="openEdit(row)"
          >
            编辑
          </button>
          <button
            type="button"
            class="portal-button portal-button--small portal-button--danger"
            :data-testid="`delete-asset-${row.secId}`"
            @click.stop="askDelete(row)"
          >
            删除
          </button>
        </div>
      </template>
    </FinanceTable>

    <div class="md-pager" data-testid="asset-pager">
      <span>共 {{ total }} 条，第 {{ page }} 页</span>
      <div class="md-pager__actions">
        <button
          type="button"
          class="portal-button portal-button--small"
          :disabled="page <= 1 || loading"
          @click="goPage(page - 1)"
        >
          上一页
        </button>
        <button
          type="button"
          class="portal-button portal-button--small"
          :disabled="page * pageSize >= total || loading"
          @click="goPage(page + 1)"
        >
          下一页
        </button>
      </div>
    </div>

    <div v-if="deleteError" class="portal-alert portal-alert--error" data-testid="delete-asset-error">
      <div>
        <template v-if="deleteError.code">[{{ deleteError.code }}] </template>{{ deleteError.message }}
      </div>
      <div v-if="deleteError.traceId" data-testid="delete-asset-error-trace">
        traceId: {{ deleteError.traceId }}
      </div>
    </div>

    <div v-if="deleteTarget" class="portal-modal md-inline-modal" data-testid="delete-asset-dialog">
      <div class="portal-modal__header">
        <h3>确认删除标的</h3>
      </div>
      <p class="portal-muted">确认删除标的 <strong>{{ deleteTarget.secId }}</strong>？</p>
      <div class="portal-modal__footer">
        <button class="portal-button" type="button" @click="deleteTarget = null">取消</button>
        <button
          class="portal-button portal-button--danger"
          type="button"
          :disabled="deleting"
          data-testid="confirm-delete-asset"
          @click="confirmDelete"
        >
          {{ deleting ? '删除中…' : '确认删除' }}
        </button>
      </div>
    </div>

    <DetailDrawer
      :model-value="assetDetailVisible"
      title="标的详情"
      :entity-id="assetDetailRow?.secId ?? ''"
      :subtitle="assetDetailRow?.secName ?? ''"
      :status="assetDetailRow?.riskRating ?? null"
      :status-label="assetDetailRow?.riskRating ? `评级 ${assetDetailRow.riskRating}` : ''"
      status-type="primary"
      :width="600"
      :loading="assetDetailLoading"
      :sections="assetDetailSections"
      @update:model-value="assetDetailVisible = $event"
    >
      <section
        v-if="assetDetailRedemptions.length > 0"
        class="md-detail-redemptions"
        data-testid="asset-detail-redemptions"
      >
        <h4 class="md-detail-redemptions__title">开放计划明细</h4>
        <div
          v-for="item in assetDetailRedemptions"
          :key="item.seqNo"
          class="md-detail-redemption-item"
        >
          <span class="md-detail-redemption-item__seq">{{ item.seqNo }}</span>
          <span>{{ item.openType ?? '-' }}</span>
          <span>{{ item.raiseStartDate ?? '-' }} ~ {{ item.raiseEndDate ?? '-' }}</span>
          <span>{{ item.tropFundNextOpenDate ?? '-' }}</span>
        </div>
      </section>
    </DetailDrawer>

    <div
      v-if="drawerVisible"
      class="portal-drawer-overlay"
      data-testid="asset-drawer-overlay"
      @click.self="drawerVisible = false"
    >
      <aside class="portal-drawer" data-testid="asset-edit-drawer">
        <div class="portal-drawer__header">
          <h3>{{ editingSecId ? '编辑标的' : '新增标的' }}</h3>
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
              <label for="af-secId">标的代码</label>
              <input
                id="af-secId"
                v-model="form.secId"
                class="portal-input"
                data-testid="asset-form-secId"
                :disabled="Boolean(editingSecId)"
              />
            </div>
            <div class="portal-field">
              <label for="af-secName">标的名称</label>
              <input
                id="af-secName"
                v-model="form.secName"
                class="portal-input"
                data-testid="asset-form-secName"
              />
            </div>
            <div class="portal-field">
              <label for="af-secType">标的类型</label>
              <input id="af-secType" v-model="form.secType" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="af-secType2">二级类型</label>
              <input id="af-secType2" v-model="form.secType2" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="af-ccy">币种</label>
              <input id="af-ccy" v-model="form.ccy" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="af-customerName">发行人</label>
              <input id="af-customerName" v-model="form.customerName" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="af-tradeMarket">交易市场</label>
              <input id="af-tradeMarket" v-model="form.tradeMarket" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="af-riskRating">风险评级</label>
              <input id="af-riskRating" v-model="form.riskRating" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="af-startDate">起息日</label>
              <input id="af-startDate" v-model="form.startDate" class="portal-input" type="date" />
            </div>
            <div class="portal-field">
              <label for="af-endDate">到期日</label>
              <input id="af-endDate" v-model="form.endDate" class="portal-input" type="date" />
            </div>
            <div class="portal-field">
              <label for="af-colRate">票面利率</label>
              <input id="af-colRate" v-model="form.colRate" class="portal-input" />
            </div>
            <div class="portal-field">
              <label for="af-openType">开放类型</label>
              <input id="af-openType" v-model="form.openType" class="portal-input" />
            </div>
          </div>
          <div v-if="formError" class="portal-alert portal-alert--error" data-testid="asset-form-error">
            {{ formError }}
          </div>
        </div>
        <div class="portal-drawer__footer">
          <span class="portal-muted">保留历史列名 OUPON_SPECIES / STOCT_INVEST_NATURE 等映射</span>
          <div class="portal-row">
            <button class="portal-button" type="button" @click="drawerVisible = false">取消</button>
            <button
              class="portal-button portal-button--primary"
              type="button"
              :disabled="saving"
              data-testid="save-asset-button"
              @click="submitForm"
            >
              {{ saving ? '保存中…' : '保存' }}
            </button>
          </div>
        </div>
      </aside>
    </div>

    <div
      v-if="redemptionAsset"
      class="portal-drawer-overlay"
      data-testid="redemption-drawer-overlay"
      @click.self="closeRedemptions"
    >
      <aside class="portal-drawer portal-drawer--wide" data-testid="redemption-drawer">
        <div class="portal-drawer__header">
          <h3>赎回开放计划 · {{ redemptionAsset.secId }}</h3>
          <button
            class="portal-button portal-button--ghost portal-button--small"
            type="button"
            @click="closeRedemptions"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div v-if="redemptionError" class="portal-alert portal-alert--error" data-testid="redemption-error">
            {{ redemptionError }}
          </div>
          <FinanceTable
            :columns="redemptionColumns"
            :data="redemptions"
            row-key="seqNo"
            table-id="md-asset-redemptions"
            :loading="redemptionLoading"
            :height="240"
          />
          <div class="md-redemption-form">
            <h4>新增开放计划</h4>
            <div class="md-form-grid">
              <div class="portal-field">
                <label for="rf-seqNo">序号</label>
                <input
                  id="rf-seqNo"
                  v-model="redemptionForm.seqNo"
                  class="portal-input"
                  data-testid="redemption-form-seqNo"
                />
              </div>
              <div class="portal-field">
                <label for="rf-openType">开放类型</label>
                <input id="rf-openType" v-model="redemptionForm.openType" class="portal-input" />
              </div>
              <div class="portal-field">
                <label for="rf-raiseStart">募集开始</label>
                <input
                  id="rf-raiseStart"
                  v-model="redemptionForm.raiseStartDate"
                  class="portal-input"
                  type="date"
                />
              </div>
              <div class="portal-field">
                <label for="rf-raiseEnd">募集结束</label>
                <input
                  id="rf-raiseEnd"
                  v-model="redemptionForm.raiseEndDate"
                  class="portal-input"
                  type="date"
                />
              </div>
              <div class="portal-field">
                <label for="rf-vdate">估值日</label>
                <input id="rf-vdate" v-model="redemptionForm.vdate" class="portal-input" type="date" />
              </div>
              <div class="portal-field">
                <label for="rf-nextOpen">下次开放日</label>
                <input
                  id="rf-nextOpen"
                  v-model="redemptionForm.tropFundNextOpenDate"
                  class="portal-input"
                  type="date"
                />
              </div>
            </div>
            <div class="portal-row" style="justify-content: flex-end; margin-top: 10px">
              <button
                class="portal-button portal-button--primary"
                type="button"
                :disabled="redemptionSaving"
                data-testid="submit-redemption-button"
                @click="submitRedemption"
              >
                {{ redemptionSaving ? '保存中…' : '新增赎回计划' }}
              </button>
            </div>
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

.portal-drawer--wide {
  width: 760px;
}

.md-redemption-form {
  padding-top: 8px;
  border-top: 1px solid var(--fin-border);
}

.md-redemption-form h4 {
  margin: 0 0 8px;
  font-size: 13px;
}

.md-kpi {
  margin-bottom: 2px;
}

.md-detail-redemptions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.md-detail-redemptions__title {
  margin: 0 0 2px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--fin-border);
  color: var(--fin-text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.md-detail-redemption-item {
  display: grid;
  grid-template-columns: 70px 70px 1fr 100px;
  gap: 8px;
  font-size: 12px;
  color: var(--fin-text-secondary);
  font-variant-numeric: tabular-nums;
}

.md-detail-redemption-item__seq {
  color: var(--fin-primary);
  font-weight: 600;
}
</style>
