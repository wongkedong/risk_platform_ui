<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  FinanceTable,
  QueryFilterBar,
  useTablePreference,
  type FinanceTableColumn,
} from '@risk-platform/shared-ui';
import {
  createScaleConfig,
  deleteScaleConfig,
  describeError,
  listCompetitionGroupFunds,
  listCompetitionGroups,
  listCompetitionRanks,
  listScaleConfigs,
  type CompetitionGroupFundView,
  type CompetitionGroupView,
  type CompetitionRankView,
  type ScaleConfigView,
} from '../../api/performanceApi';

const groupPreference = useTablePreference('performance-competition-groups');
const fundPreference = useTablePreference('performance-competition-funds');
const rankPreference = useTablePreference('performance-competition-ranks');
const scalePreference = useTablePreference('performance-scale-configs');

const keyword = ref('');
const groupId = ref('');
const validDate = ref('2026-12-30');
const page = ref(1);
const pageSize = ref(20);
const total = ref(0);
const loading = ref(false);
const loadError = ref<string | null>(null);

const groups = ref<CompetitionGroupView[]>([]);
const selectedGroupId = ref('');
const funds = ref<CompetitionGroupFundView[]>([]);
const fundLoading = ref(false);
const ranks = ref<CompetitionRankView[]>([]);
const rankLoading = ref(false);
const rankTotal = ref(0);

const currentPortfolioId = computed(() => funds.value[0]?.secId ?? 'DEMO_PTL_001');

function isCurrentPortfolio(row: CompetitionRankView): boolean {
  const id = String(row.portId ?? '');
  return Boolean(id) && (id === currentPortfolioId.value || id === 'DEMO_PTL_001');
}

function percentileOf(row: CompetitionRankView): number {
  const rank = Number(row.rank ?? 0);
  const total = Math.max(rankTotal.value, ranks.value.length, 1);
  if (!Number.isFinite(rank) || rank <= 0) {
    return 0;
  }
  const value = ((total - rank + 1) / total) * 100;
  return Math.max(0, Math.min(100, Math.round(value)));
}

// ------------------------------------------------------------------ scale config drawer
const scaleDrawerVisible = ref(false);
const scaleLoading = ref(false);
const scaleSaving = ref(false);
const scaleError = ref<string | null>(null);
const scaleConfigs = ref<ScaleConfigView[]>([]);
const scaleForm = reactive({
  configName: '',
  intervalType: '左开右闭',
  thresholds: '100,500',
  bucketingResult: '≤100,100-500,>500',
});

const groupColumns: FinanceTableColumn<CompetitionGroupView>[] = [
  { key: 'groupId', title: '同业组代码', width: 150, fixed: 'left', sortable: true },
  { key: 'groupName', title: '同业组名称', width: 200 },
  { key: 'validDate', title: '计算日期', width: 120 },
  { key: 'return1M', title: '收益率(1月)', width: 120, align: 'right' },
  { key: 'sharpeMedian1M', title: '夏普中位数(1月)', width: 140, align: 'right' },
  { key: 'calmarMedian1M', title: '卡玛中位数(1月)', width: 140, align: 'right' },
  { key: 'actions', title: '操作', width: 120, fixed: 'right', sortable: false },
];

const fundColumns: FinanceTableColumn<CompetitionGroupFundView>[] = [
  { key: 'secId', title: '基金/组合代码', width: 150, fixed: 'left', sortable: true },
  { key: 'portfolioName', title: '组合名称', width: 200 },
  { key: 'secName', title: '基金名称', width: 200 },
  { key: 'return1M', title: '收益率(1月)', width: 120, align: 'right' },
  { key: 'sharp1M', title: '夏普(1月)', width: 110, align: 'right' },
  { key: 'karma1M', title: '卡玛(1月)', width: 110, align: 'right' },
];

const rankColumns: FinanceTableColumn<CompetitionRankView>[] = [
  { key: 'portId', title: '产品代码', width: 150, fixed: 'left', sortable: true },
  { key: 'portfolioName', title: '组合名称', width: 200 },
  { key: 'rank', title: '综合排名', width: 100, align: 'right' },
  { key: 'percentile', title: '排名分位', width: 170, sortable: false },
  { key: 'rankScore', title: '综合得分', width: 120, align: 'right' },
  { key: 'staticRank', title: '基准利率排名', width: 130, align: 'right' },
  { key: 'startDate', title: '分析开始日', width: 170 },
  { key: 'endDate', title: '分析结束日', width: 170 },
];

const scaleColumns: FinanceTableColumn<ScaleConfigView>[] = [
  { key: 'configName', title: '配置名称', width: 180, fixed: 'left', sortable: true },
  { key: 'intervalType', title: '区间类型', width: 110 },
  {
    key: 'thresholds',
    title: '分档阈值',
    width: 220,
    formatter: (value: unknown) => (Array.isArray(value) ? value.join(', ') : String(value ?? '')),
  },
  {
    key: 'bucketingResult',
    title: '分档结果',
    width: 240,
    formatter: (value: unknown) => (Array.isArray(value) ? value.join(' / ') : String(value ?? '')),
  },
  { key: 'actions', title: '操作', width: 90, fixed: 'right', sortable: false },
];

async function loadGroups(): Promise<void> {
  loadError.value = null;
  loading.value = true;
  try {
    const result = await listCompetitionGroups({
      keyword: keyword.value.trim() || undefined,
      groupId: groupId.value.trim() || undefined,
      validDate: validDate.value || undefined,
      page: page.value,
      pageSize: pageSize.value,
    });
    groups.value = result.items ?? [];
    total.value = result.total ?? 0;
    const stillExists = groups.value.some((item) => item.groupId === selectedGroupId.value);
    if (!stillExists) {
      selectedGroupId.value = groups.value[0]?.groupId ?? '';
    }
    if (selectedGroupId.value) {
      await loadFunds();
    } else {
      funds.value = [];
    }
  } catch (error) {
    groups.value = [];
    total.value = 0;
    loadError.value = describeError(error).message;
  } finally {
    loading.value = false;
  }
}

async function loadFunds(): Promise<void> {
  if (!selectedGroupId.value) {
    funds.value = [];
    return;
  }
  fundLoading.value = true;
  try {
    funds.value = await listCompetitionGroupFunds(
      selectedGroupId.value,
      validDate.value || undefined,
    );
  } catch {
    funds.value = [];
  } finally {
    fundLoading.value = false;
  }
}

async function loadRanks(): Promise<void> {
  rankLoading.value = true;
  try {
    const result = await listCompetitionRanks({
      startDate: '2026-12-01',
      endDate: validDate.value || '2026-12-30',
      page: 1,
      pageSize: 20,
    });
    ranks.value = result.items ?? [];
    rankTotal.value = Number(result.total ?? ranks.value.length);
  } catch {
    ranks.value = [];
    rankTotal.value = 0;
  } finally {
    rankLoading.value = false;
  }
}

function selectGroup(row: CompetitionGroupView): void {
  if (!row.groupId) {
    return;
  }
  selectedGroupId.value = row.groupId;
  void loadFunds();
}

function onSearch(): void {
  page.value = 1;
  void loadGroups();
  void loadRanks();
}

function onReset(): void {
  keyword.value = '';
  groupId.value = '';
  validDate.value = '2026-12-30';
  page.value = 1;
  void loadGroups();
  void loadRanks();
}

function parseList(text: string): string[] {
  return text
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

async function loadScaleConfigs(): Promise<void> {
  scaleLoading.value = true;
  scaleError.value = null;
  try {
    scaleConfigs.value = await listScaleConfigs();
  } catch (error) {
    scaleConfigs.value = [];
    scaleError.value = describeError(error).message;
  } finally {
    scaleLoading.value = false;
  }
}

async function openScaleDrawer(): Promise<void> {
  scaleDrawerVisible.value = true;
  scaleError.value = null;
  await loadScaleConfigs();
}

async function submitScaleConfig(): Promise<void> {
  scaleError.value = null;
  if (!scaleForm.configName.trim()) {
    scaleError.value = '配置名称不能为空';
    return;
  }
  const thresholds = parseList(scaleForm.thresholds);
  const bucketingResult = parseList(scaleForm.bucketingResult);
  if (thresholds.length === 0 || bucketingResult.length !== thresholds.length + 1) {
    scaleError.value = '分档结果数量必须等于分档阈值数量加一';
    return;
  }
  scaleSaving.value = true;
  try {
    await createScaleConfig({
      configName: scaleForm.configName.trim(),
      intervalType: scaleForm.intervalType,
      thresholds,
      bucketingResult,
    });
    scaleForm.configName = '';
    await loadScaleConfigs();
  } catch (error) {
    scaleError.value = describeError(error).message;
  } finally {
    scaleSaving.value = false;
  }
}

async function removeScaleConfig(row: ScaleConfigView): Promise<void> {
  if (row.id === undefined || row.id === null) {
    return;
  }
  scaleError.value = null;
  try {
    await deleteScaleConfig(row.id);
    await loadScaleConfigs();
  } catch (error) {
    scaleError.value = describeError(error).message;
  }
}

onMounted(() => {
  void loadGroups();
  void loadRanks();
});
</script>

<template>
  <section class="group-page" data-testid="competition-group-page">
    <header class="group-page__header">
      <div>
        <h2 class="group-page__title">同业竞争组对比</h2>
        <p class="group-page__subtitle">同业组列表、成员排名对比与规模分档配置</p>
      </div>
      <div class="group-page__actions">
        <button
          type="button"
          class="portal-button portal-button--small"
          data-testid="open-scale-config-drawer"
          @click="openScaleDrawer"
        >
          规模分档配置
        </button>
      </div>
    </header>

    <QueryFilterBar
      title="同业组筛选"
      :loading="loading"
      :active-count="[keyword, groupId, validDate].filter(Boolean).length"
      @search="onSearch"
      @reset="onReset"
    >
      <label class="group-filter-field">
        <span>关键字</span>
        <input
          v-model="keyword"
          class="portal-input group-filter-input"
          type="text"
          placeholder="同业组代码 / 名称"
          data-testid="competition-group-keyword"
          @keyup.enter="onSearch"
        />
      </label>
      <label class="group-filter-field">
        <span>同业组代码</span>
        <input
          v-model="groupId"
          class="portal-input group-filter-input"
          type="text"
          data-testid="competition-group-id"
        />
      </label>
      <label class="group-filter-field">
        <span>计算日期</span>
        <input
          v-model="validDate"
          class="portal-input group-filter-input"
          type="date"
          data-testid="competition-valid-date"
        />
      </label>
    </QueryFilterBar>

    <div v-if="loadError" class="portal-alert portal-alert--error" data-testid="competition-group-error">
      {{ loadError }}
    </div>

    <section class="group-section">
      <div class="group-card-title">同业竞争组列表</div>
      <div data-testid="competition-group-table">
        <FinanceTable
          :columns="groupColumns"
          :data="groups"
          row-key="groupId"
          table-id="performance-competition-groups"
          :loading="loading"
          :height="280"
          :preference-loader="groupPreference.preferenceLoader"
          :preference-saver="groupPreference.preferenceSaver"
        >
          <template #cell-actions="{ row }">
            <button
              type="button"
              class="portal-button portal-button--small"
              :data-testid="`view-group-members-${row.groupId}`"
              @click.stop="selectGroup(row)"
            >
              查看成员
            </button>
          </template>
        </FinanceTable>
      </div>
    </section>

    <section class="group-section">
      <div class="group-card-title">
        成员对比：{{ selectedGroupId || '--' }}
      </div>
      <div data-testid="competition-member-table">
        <FinanceTable
          :columns="fundColumns"
          :data="funds"
          row-key="secId"
          table-id="performance-competition-funds"
          :loading="fundLoading"
          :height="260"
          :preference-loader="fundPreference.preferenceLoader"
          :preference-saver="fundPreference.preferenceSaver"
        />
      </div>
    </section>

    <section class="group-section">
      <div class="group-card-title">同业排名对比</div>
      <div data-testid="competition-rank-table">
        <FinanceTable
          :columns="rankColumns"
          :data="ranks"
          row-key="portId"
          table-id="performance-competition-ranks"
          :loading="rankLoading"
          :height="260"
          :preference-loader="rankPreference.preferenceLoader"
          :preference-saver="rankPreference.preferenceSaver"
        >
          <template #cell-portId="{ row }">
            <span class="group-rank-port" :class="{ 'group-rank-port--current': isCurrentPortfolio(row) }">
              {{ row.portId }}
              <span
                v-if="isCurrentPortfolio(row)"
                class="portal-tag portal-tag--success"
                :data-testid="`rank-current-${row.portId}`"
              >
                当前组合
              </span>
            </span>
          </template>
          <template #cell-percentile="{ row }">
            <div class="group-percentile" :data-testid="`rank-percentile-${row.portId}`">
              <div class="group-percentile__track">
                <div
                  class="group-percentile__bar"
                  :style="{ width: `${percentileOf(row)}%` }"
                />
              </div>
              <span class="group-percentile__text fin-tabular-nums">{{ percentileOf(row) }}%</span>
            </div>
          </template>
        </FinanceTable>
      </div>
    </section>

    <div
      v-if="scaleDrawerVisible"
      class="portal-drawer-overlay"
      data-testid="scale-config-overlay"
      @click.self="scaleDrawerVisible = false"
    >
      <aside class="portal-drawer" data-testid="scale-config-drawer">
        <div class="portal-drawer__header">
          <h3>规模分档配置（user_scale_config）</h3>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-scale-config"
            @click="scaleDrawerVisible = false"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div v-if="scaleError" class="portal-alert portal-alert--error" data-testid="scale-config-error">
            {{ scaleError }}
          </div>
          <div class="group-scale-form">
            <label class="group-filter-field">
              <span>配置名称</span>
              <input
                v-model="scaleForm.configName"
                class="portal-input"
                type="text"
                data-testid="scale-config-name"
              />
            </label>
            <label class="group-filter-field">
              <span>分档阈值（逗号分隔）</span>
              <input
                v-model="scaleForm.thresholds"
                class="portal-input"
                type="text"
                data-testid="scale-config-thresholds"
              />
            </label>
            <label class="group-filter-field">
              <span>分档结果（逗号分隔）</span>
              <input
                v-model="scaleForm.bucketingResult"
                class="portal-input"
                type="text"
                data-testid="scale-config-bucketing"
              />
            </label>
            <div class="group-scale-form__actions">
              <button
                type="button"
                class="portal-button portal-button--primary portal-button--small"
                :disabled="scaleSaving"
                data-testid="save-scale-config"
                @click="submitScaleConfig"
              >
                {{ scaleSaving ? '保存中…' : '保存配置' }}
              </button>
            </div>
          </div>
          <div data-testid="scale-config-list">
            <FinanceTable
              :columns="scaleColumns"
              :data="scaleConfigs"
              row-key="id"
              table-id="performance-scale-configs"
              :loading="scaleLoading"
              :height="300"
              :preference-loader="scalePreference.preferenceLoader"
              :preference-saver="scalePreference.preferenceSaver"
            >
              <template #cell-actions="{ row }">
                <button
                  type="button"
                  class="portal-button portal-button--small portal-button--danger"
                  :data-testid="`delete-scale-config-${row.id}`"
                  @click.stop="removeScaleConfig(row)"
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
.group-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.group-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.group-page__title {
  margin: 0;
  font-size: 17px;
}

.group-page__subtitle {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.group-filter-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.group-filter-input {
  width: 180px;
  min-width: 180px;
  max-width: 100%;
}

.group-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.group-card-title {
  font-size: 13px;
  font-weight: 600;
}

.group-scale-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 12px;
}

.group-scale-form__actions {
  display: flex;
  align-items: flex-end;
}

.group-rank-port {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.group-rank-port--current {
  color: var(--fin-primary);
  font-weight: 600;
}

.group-percentile {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.group-percentile__track {
  flex: 1;
  height: 6px;
  border-radius: 2px;
  background: var(--fin-surface-muted);
  border: 1px solid var(--fin-border);
  overflow: hidden;
}

.group-percentile__bar {
  height: 100%;
  border-radius: 2px;
  background: var(--fin-primary);
  transition: width 0.2s ease;
}

.group-percentile__text {
  flex: 0 0 42px;
  text-align: right;
  font-size: 12px;
  color: var(--fin-text-secondary);
}
</style>
