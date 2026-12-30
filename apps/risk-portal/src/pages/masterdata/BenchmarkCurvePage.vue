<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  FinanceChart,
  FinanceTable,
  useTablePreference,
  type FinanceChartOption,
  type FinanceTableColumn,
} from '@risk-platform/shared-ui';
import {
  createBenchmarkScheme,
  describeError,
  listBenchmarkSchemes,
  listCurveQuotes,
  listCurves,
  updateBenchmarkScheme,
  type BenchmarkSchemeRequest,
  type BenchmarkSchemeView,
  type CurveQuoteRow,
  type CurveRow,
} from '../../api/masterdataApi';

const schemePreference = useTablePreference('md-benchmark-schemes');
const curvePreference = useTablePreference('md-curves');
const quotePreference = useTablePreference('md-curve-quotes');

const schemeKeyword = ref('');
const schemes = ref<BenchmarkSchemeView[]>([]);
const schemesLoading = ref(false);
const schemesError = ref<string | null>(null);
const schemeDrawerVisible = ref(false);
const editingSeqno = ref<string | null>(null);
const schemeSaving = ref(false);
const schemeFormError = ref<string | null>(null);
const schemeForm = reactive({
  seqno: '',
  schemeName: '',
  classCode: '',
  effectiveDate: '',
  effectFlag: true,
});

const curveKeyword = ref('');
const curves = ref<CurveRow[]>([]);
const curvesLoading = ref(false);
const curvesError = ref<string | null>(null);
const selectedCurveId = ref<string | null>(null);
const startDate = ref('');
const endDate = ref('');
const quotes = ref<CurveQuoteRow[]>([]);
const quotesLoading = ref(false);
const quotesError = ref<string | null>(null);

const schemeColumns: FinanceTableColumn<BenchmarkSchemeView>[] = [
  { key: 'seqno', title: '方案编号', width: 140, fixed: 'left', sortable: true },
  { key: 'schemeName', title: '方案名称', width: 200 },
  { key: 'classCode', title: '分类编码', width: 140 },
  { key: 'effectiveDate', title: '生效日期', width: 130 },
  {
    key: 'effectFlag',
    title: '启用状态',
    width: 100,
    formatter: (value) => (value === true || value === 'true' ? '启用' : '停用'),
  },
  { key: 'actions', title: '操作', width: 100, fixed: 'right', sortable: false },
];

const curveColumns: FinanceTableColumn<CurveRow>[] = [
  { key: 'curveId', title: '曲线编号', width: 140, fixed: 'left', sortable: true },
  { key: 'curveName', title: '曲线名称', width: 180 },
  { key: 'curveVariety', title: '券种', width: 100 },
  { key: 'effectFlag', title: '状态', width: 80 },
  { key: 'remark', title: '备注', width: 160 },
];

const quoteColumns: FinanceTableColumn<CurveQuoteRow>[] = [
  { key: 'validDate', title: '生效日期', width: 120, sortable: true },
  { key: 'kPoint', title: '关键期限(月)', width: 120, align: 'right' },
  { key: 'yield', title: '收益率(%)', width: 120, align: 'right' },
  { key: 'nPoint', title: 'N 点', width: 100, align: 'right' },
  { key: 'effectFlag', title: '状态', width: 80 },
];

const chartOption = computed<FinanceChartOption>(() => {
  const sorted = [...quotes.value]
    .filter((item) => item.validDate)
    .sort((a, b) => String(a.validDate).localeCompare(String(b.validDate)));
  const formatTooltip = (params: unknown): string => {
    const list = Array.isArray(params) ? params : [params];
    const first = (list[0] ?? {}) as Record<string, unknown>;
    const index = Number(first.dataIndex ?? 0);
    const quote = sorted[index];
    const rawYield = quote?.yield ?? first.value;
    const yieldNum = Number(rawYield);
    const yieldText = Number.isFinite(yieldNum) ? yieldNum.toFixed(4) : String(rawYield ?? '-');
    const lines = [
      `<div style="font-weight:600;margin-bottom:4px">${String(quote?.validDate ?? first.name ?? '-')}</div>`,
      `<div>关键期限(月)：<strong>${quote?.kPoint ?? '-'}</strong></div>`,
      `<div>收益率：<strong>${yieldText}%</strong></div>`,
    ];
    return lines.join('');
  };
  return {
    title: {
      text: selectedCurveId.value ? `收益率曲线预览 · ${selectedCurveId.value}` : '收益率曲线预览',
      left: 'center',
      textStyle: { fontSize: 13 },
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      formatter: formatTooltip,
    },
    grid: { left: 56, right: 24, top: 48, bottom: 40 },
    xAxis: {
      type: 'category',
      data: sorted.map((item) => String(item.validDate ?? '')),
      name: '日期',
      axisPointer: { label: { show: true } },
    },
    yAxis: {
      type: 'value',
      name: '收益率(%)',
      scale: true,
      axisLabel: { formatter: '{value}%' },
    },
    series: [
      {
        name: '收益率',
        type: 'line',
        smooth: true,
        showSymbol: true,
        symbolSize: 6,
        emphasis: { focus: 'series' },
        lineStyle: { width: 2 },
        areaStyle: { opacity: 0.08 },
        data: sorted.map((item) => {
          const num = Number(item.yield);
          return Number.isFinite(num) ? num : null;
        }),
      },
    ],
  };
});

async function loadSchemes(): Promise<void> {
  schemesLoading.value = true;
  schemesError.value = null;
  try {
    schemes.value = await listBenchmarkSchemes(schemeKeyword.value.trim() || undefined);
  } catch (error) {
    schemes.value = [];
    schemesError.value = describeError(error).message;
  } finally {
    schemesLoading.value = false;
  }
}

function openCreateScheme(): void {
  Object.assign(schemeForm, {
    seqno: '',
    schemeName: '',
    classCode: '',
    effectiveDate: '',
    effectFlag: true,
  });
  editingSeqno.value = null;
  schemeFormError.value = null;
  schemeDrawerVisible.value = true;
}

function openEditScheme(row: BenchmarkSchemeView): void {
  Object.assign(schemeForm, {
    seqno: row.seqno ?? '',
    schemeName: row.schemeName ?? '',
    classCode: row.classCode ?? '',
    effectiveDate: row.effectiveDate ?? '',
    effectFlag: row.effectFlag !== false,
  });
  editingSeqno.value = row.seqno;
  schemeFormError.value = null;
  schemeDrawerVisible.value = true;
}

async function submitScheme(): Promise<void> {
  schemeFormError.value = null;
  if (!schemeForm.seqno.trim() || !schemeForm.schemeName.trim()) {
    schemeFormError.value = '方案编号与方案名称不能为空';
    return;
  }
  schemeSaving.value = true;
  try {
    const payload: BenchmarkSchemeRequest = {
      seqno: schemeForm.seqno.trim(),
      schemeName: schemeForm.schemeName.trim(),
      classCode: schemeForm.classCode.trim() || undefined,
      effectiveDate: schemeForm.effectiveDate || undefined,
      effectFlag: schemeForm.effectFlag,
    };
    if (editingSeqno.value) {
      await updateBenchmarkScheme(editingSeqno.value, payload);
    } else {
      await createBenchmarkScheme(payload);
    }
    schemeDrawerVisible.value = false;
    await loadSchemes();
  } catch (error) {
    schemeFormError.value = describeError(error).message;
  } finally {
    schemeSaving.value = false;
  }
}

async function loadCurves(): Promise<void> {
  curvesLoading.value = true;
  curvesError.value = null;
  try {
    curves.value = await listCurves(curveKeyword.value.trim() || undefined);
    if (!selectedCurveId.value && curves.value.length > 0) {
      selectedCurveId.value = curves.value[0].curveId;
    }
  } catch (error) {
    curves.value = [];
    curvesError.value = describeError(error).message;
  } finally {
    curvesLoading.value = false;
  }
}

function selectCurve(row: CurveRow): void {
  selectedCurveId.value = row.curveId;
}

async function queryQuotes(): Promise<void> {
  if (!selectedCurveId.value) {
    quotesError.value = '请先选择收益率曲线';
    return;
  }
  quotesLoading.value = true;
  quotesError.value = null;
  try {
    quotes.value = await listCurveQuotes(selectedCurveId.value, {
      startDate: startDate.value || undefined,
      endDate: endDate.value || undefined,
    });
  } catch (error) {
    quotes.value = [];
    quotesError.value = describeError(error).message;
  } finally {
    quotesLoading.value = false;
  }
}

onMounted(() => {
  void loadSchemes();
  void loadCurves();
});
</script>

<template>
  <section class="md-page" data-testid="benchmark-curve-page">
    <header class="md-page__header">
      <div>
        <h2 class="md-page__title">基准方案与收益率曲线</h2>
        <p class="md-page__subtitle">维护基准方案配置，查询曲线报价并以折线图预览收益率。</p>
      </div>
    </header>

    <section class="md-panel" data-testid="benchmark-scheme-panel">
      <div class="md-panel__header">
        <h3>基准方案配置</h3>
        <div class="portal-row">
          <input
            v-model="schemeKeyword"
            class="portal-input md-filter-input"
            placeholder="按方案名称检索"
            data-testid="benchmark-keyword"
            @keyup.enter="loadSchemes"
          />
          <button
            type="button"
            class="portal-button portal-button--small"
            data-testid="search-benchmark-button"
            @click="loadSchemes"
          >
            查询
          </button>
          <button
            type="button"
            class="portal-button portal-button--primary portal-button--small"
            data-testid="create-benchmark-button"
            @click="openCreateScheme"
          >
            新增方案
          </button>
        </div>
      </div>
      <div v-if="schemesError" class="portal-alert portal-alert--error" data-testid="benchmark-error">
        {{ schemesError }}
      </div>
      <FinanceTable
        :columns="schemeColumns"
        :data="schemes"
        row-key="seqno"
        table-id="md-benchmark-schemes"
        :loading="schemesLoading"
        :height="260"
        :preference-loader="schemePreference.preferenceLoader"
        :preference-saver="schemePreference.preferenceSaver"
      >
        <template #cell-actions="{ row }">
          <button
            type="button"
            class="portal-button portal-button--small"
            :data-testid="`edit-benchmark-${row.seqno}`"
            @click.stop="openEditScheme(row)"
          >
            编辑
          </button>
        </template>
      </FinanceTable>
    </section>

    <section class="md-panel" data-testid="curve-panel">
      <div class="md-panel__header">
        <h3>收益率曲线查询与预览</h3>
        <div class="portal-row">
          <input
            v-model="curveKeyword"
            class="portal-input md-filter-input"
            placeholder="按曲线编号/名称检索"
            data-testid="curve-keyword"
            @keyup.enter="loadCurves"
          />
          <button
            type="button"
            class="portal-button portal-button--small"
            data-testid="search-curve-button"
            @click="loadCurves"
          >
            查询曲线
          </button>
        </div>
      </div>
      <div v-if="curvesError" class="portal-alert portal-alert--error">{{ curvesError }}</div>

      <div class="md-curve-layout">
        <div class="md-curve-list">
          <FinanceTable
            :columns="curveColumns"
            :data="curves"
            row-key="curveId"
            table-id="md-curves"
            :loading="curvesLoading"
            :height="260"
            :preference-loader="curvePreference.preferenceLoader"
            :preference-saver="curvePreference.preferenceSaver"
            @row-click="selectCurve"
          />
        </div>
        <div class="md-curve-detail">
          <div class="md-curve-toolbar">
            <span class="portal-muted">
              当前曲线：{{ selectedCurveId || '未选择' }}
            </span>
            <div class="portal-row">
              <label class="md-inline-filter">
                <span>开始日期</span>
                <input
                  v-model="startDate"
                  class="portal-input md-date-input"
                  type="date"
                  data-testid="curve-start-date"
                />
              </label>
              <label class="md-inline-filter">
                <span>结束日期</span>
                <input
                  v-model="endDate"
                  class="portal-input md-date-input"
                  type="date"
                  data-testid="curve-end-date"
                />
              </label>
              <button
                type="button"
                class="portal-button portal-button--primary portal-button--small"
                data-testid="query-curve-quotes-button"
                :disabled="quotesLoading"
                @click="queryQuotes"
              >
                {{ quotesLoading ? '加载中…' : '查询报价' }}
              </button>
            </div>
          </div>
          <div v-if="quotesError" class="portal-alert portal-alert--error" data-testid="quotes-error">
            {{ quotesError }}
          </div>
          <div data-testid="curve-chart-container">
            <FinanceChart :option="chartOption" :height="260" :loading="quotesLoading" />
          </div>
          <FinanceTable
            :columns="quoteColumns"
            :data="quotes"
            row-key="validDate"
            table-id="md-curve-quotes"
            :loading="quotesLoading"
            :height="220"
            :preference-loader="quotePreference.preferenceLoader"
            :preference-saver="quotePreference.preferenceSaver"
          />
        </div>
      </div>
    </section>

    <div
      v-if="schemeDrawerVisible"
      class="portal-drawer-overlay"
      data-testid="benchmark-drawer-overlay"
      @click.self="schemeDrawerVisible = false"
    >
      <aside class="portal-drawer" data-testid="benchmark-edit-drawer">
        <div class="portal-drawer__header">
          <h3>{{ editingSeqno ? '编辑基准方案' : '新增基准方案' }}</h3>
          <button
            class="portal-button portal-button--ghost portal-button--small"
            type="button"
            @click="schemeDrawerVisible = false"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div class="portal-field">
            <label for="bs-seqno">方案编号</label>
            <input
              id="bs-seqno"
              v-model="schemeForm.seqno"
              class="portal-input"
              data-testid="benchmark-form-seqno"
              :disabled="Boolean(editingSeqno)"
            />
          </div>
          <div class="portal-field">
            <label for="bs-name">方案名称</label>
            <input
              id="bs-name"
              v-model="schemeForm.schemeName"
              class="portal-input"
              data-testid="benchmark-form-name"
            />
          </div>
          <div class="portal-field">
            <label for="bs-class">分类编码</label>
            <input id="bs-class" v-model="schemeForm.classCode" class="portal-input" />
          </div>
          <div class="portal-field">
            <label for="bs-date">生效日期</label>
            <input
              id="bs-date"
              v-model="schemeForm.effectiveDate"
              class="portal-input"
              type="date"
              data-testid="benchmark-form-date"
            />
          </div>
          <div class="portal-row">
            <label class="portal-row">
              <input v-model="schemeForm.effectFlag" type="checkbox" />
              <span>启用</span>
            </label>
          </div>
          <div
            v-if="schemeFormError"
            class="portal-alert portal-alert--error"
            data-testid="benchmark-form-error"
          >
            {{ schemeFormError }}
          </div>
        </div>
        <div class="portal-drawer__footer">
          <span class="portal-muted">保存后触发 MASTERDATA_BENCHMARK_CHANGED 事件</span>
          <div class="portal-row">
            <button class="portal-button" type="button" @click="schemeDrawerVisible = false">取消</button>
            <button
              class="portal-button portal-button--primary"
              type="button"
              :disabled="schemeSaving"
              data-testid="save-benchmark-button"
              @click="submitScheme"
            >
              {{ schemeSaving ? '保存中…' : '保存' }}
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

.md-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.md-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.md-panel__header h3 {
  margin: 0;
  font-size: 14px;
}

.md-filter-input {
  width: 180px;
  min-width: 180px;
  max-width: 100%;
}

.md-curve-layout {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}

.md-curve-detail {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.md-curve-toolbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
}

.md-inline-filter {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 11px;
  color: var(--fin-text-secondary);
}

.md-date-input {
  width: 180px;
  min-width: 180px;
  max-width: 100%;
}
</style>
