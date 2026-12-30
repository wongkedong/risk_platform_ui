<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  FinanceTable,
  KpiMetricStrip,
  QueryFilterBar,
  useTablePreference,
  type FinanceTableColumn,
  type KpiMetricItem,
} from '@risk-platform/shared-ui';
import {
  batchAssignLabels,
  createLabel,
  deleteLabel,
  describeError,
  listLabels,
  updateLabel,
  type ErrorDisplay,
  type LabelRequest,
  type LabelView,
} from '../../api/masterdataApi';

const tablePreference = useTablePreference('md-labels');

const keyword = ref('');
const page = ref(1);
const pageSize = ref(20);
const total = ref(0);
const rows = ref<LabelView[]>([]);
const loading = ref(false);
const loadError = ref<string | null>(null);
const selectedIds = ref<string[]>([]);

const kpiItems = computed<KpiMetricItem[]>(() => {
  const dynamicCount = rows.value.filter((row) => Boolean(row.dynamic)).length;
  const sourceTables = new Set(rows.value.map((row) => row.labelSourceTable).filter(Boolean));
  return [
    {
      key: 'total',
      title: '标签总数',
      value: total.value,
      unit: '个',
      hint: '当前筛选条件',
      tone: 'primary',
    },
    {
      key: 'page',
      title: '本页标签',
      value: rows.value.length,
      unit: '个',
      hint: `第 ${page.value} 页`,
    },
    {
      key: 'dynamic',
      title: '动态标签',
      value: dynamicCount,
      unit: '个',
      hint: '本页动态计算',
      tone: dynamicCount > 0 ? 'warning' : 'default',
    },
    {
      key: 'sources',
      title: '来源表',
      value: sourceTables.size,
      unit: '张',
      hint: '本页去重统计',
    },
    {
      key: 'selected',
      title: '已选标签',
      value: selectedIds.value.length,
      unit: '个',
      hint: '批量加标待处理',
    },
  ];
});

const drawerVisible = ref(false);
const editingLabelId = ref<string | null>(null);
const saving = ref(false);
const formError = ref<string | null>(null);
const form = reactive({
  labelId: '',
  labelName: '',
  labelDesc: '',
  labelType: '',
  labelSourceTable: '',
  dynamic: false,
  sortOrder: '0',
  dateDim: '',
});

const deleteTarget = ref<LabelView | null>(null);
const deleting = ref(false);
const deleteError = ref<ErrorDisplay | null>(null);

const batchVisible = ref(false);
const batchSaving = ref(false);
const batchError = ref<string | null>(null);
const batchMessage = ref<string | null>(null);
const batchForm = reactive({
  labelGroupNo: '',
  labelType: '',
  dynamic: false,
  labelDesc: '',
  sortOrder: '0',
  dateDim: '',
  labelSourceTable: '',
});

const columns: FinanceTableColumn<LabelView>[] = [
  { key: 'select', title: '选择', width: 64, sortable: false },
  { key: 'labelId', title: '标签编码', width: 150, fixed: 'left', sortable: true },
  { key: 'labelName', title: '标签名称', width: 180 },
  { key: 'labelType', title: '标签类型', width: 110 },
  { key: 'labelSourceTable', title: '来源表', width: 180 },
  { key: 'dynamic', title: '动态', width: 80, formatter: (value) => (value ? '是' : '否') },
  { key: 'sortOrder', title: '排序', width: 80, align: 'right' },
  { key: 'dateDim', title: '日期维度', width: 110 },
  { key: 'labelDesc', title: '描述', width: 200 },
  { key: 'actions', title: '操作', width: 150, fixed: 'right', sortable: false },
];

async function loadLabels(): Promise<void> {
  loading.value = true;
  loadError.value = null;
  try {
    const result = await listLabels({
      keyword: keyword.value.trim() || undefined,
      page: page.value,
      pageSize: pageSize.value,
    });
    rows.value = result.items ?? [];
    total.value = result.total ?? 0;
    selectedIds.value = selectedIds.value.filter((id) =>
      rows.value.some((row) => row.labelId === id),
    );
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
  void loadLabels();
}

function onReset(): void {
  keyword.value = '';
  page.value = 1;
  void loadLabels();
}

function goPage(next: number): void {
  const maxPage = Math.max(1, Math.ceil(total.value / pageSize.value));
  const target = Math.min(Math.max(1, next), maxPage);
  if (target === page.value) {
    return;
  }
  page.value = target;
  void loadLabels();
}

function toggleSelect(labelId: string): void {
  if (selectedIds.value.includes(labelId)) {
    selectedIds.value = selectedIds.value.filter((id) => id !== labelId);
  } else {
    selectedIds.value = [...selectedIds.value, labelId];
  }
}

function openCreate(): void {
  Object.assign(form, {
    labelId: '',
    labelName: '',
    labelDesc: '',
    labelType: '',
    labelSourceTable: '',
    dynamic: false,
    sortOrder: '0',
    dateDim: '',
  });
  editingLabelId.value = null;
  formError.value = null;
  drawerVisible.value = true;
}

function openEdit(row: LabelView): void {
  Object.assign(form, {
    labelId: row.labelId ?? '',
    labelName: row.labelName ?? '',
    labelDesc: row.labelDesc ?? '',
    labelType: row.labelType ?? '',
    labelSourceTable: row.labelSourceTable ?? '',
    dynamic: Boolean(row.dynamic),
    sortOrder: row.sortOrder === null || row.sortOrder === undefined ? '0' : String(row.sortOrder),
    dateDim: row.dateDim ?? '',
  });
  editingLabelId.value = row.labelId;
  formError.value = null;
  drawerVisible.value = true;
}

async function submitForm(): Promise<void> {
  formError.value = null;
  if (!form.labelId.trim() || !form.labelName.trim()) {
    formError.value = '标签编码与标签名称不能为空';
    return;
  }
  saving.value = true;
  try {
    const payload: LabelRequest = {
      labelId: form.labelId.trim(),
      labelName: form.labelName.trim(),
      labelDesc: form.labelDesc.trim() || undefined,
      labelType: form.labelType.trim() || undefined,
      labelSourceTable: form.labelSourceTable.trim() || undefined,
      dynamic: form.dynamic,
      sortOrder: Number.parseInt(form.sortOrder, 10) || 0,
      dateDim: form.dateDim.trim() || undefined,
    };
    if (editingLabelId.value) {
      await updateLabel(editingLabelId.value, payload);
    } else {
      await createLabel(payload);
    }
    drawerVisible.value = false;
    await loadLabels();
  } catch (error) {
    formError.value = describeError(error).message;
  } finally {
    saving.value = false;
  }
}

function askDelete(row: LabelView): void {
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
    await deleteLabel(target.labelId);
    deleteTarget.value = null;
    await loadLabels();
  } catch (error) {
    deleteError.value = describeError(error);
  } finally {
    deleting.value = false;
  }
}

function openBatchDialog(): void {
  Object.assign(batchForm, {
    labelGroupNo: '',
    labelType: '',
    dynamic: false,
    labelDesc: '',
    sortOrder: '0',
    dateDim: '',
    labelSourceTable: '',
  });
  batchError.value = null;
  batchMessage.value = null;
  batchVisible.value = true;
}

async function submitBatchAssign(): Promise<void> {
  batchError.value = null;
  if (selectedIds.value.length === 0) {
    batchError.value = '请先在列表中选择需要批量加标的标签';
    return;
  }
  if (!batchForm.labelGroupNo.trim()) {
    batchError.value = '标签分组编号不能为空';
    return;
  }
  batchSaving.value = true;
  try {
    const result = await batchAssignLabels({
      labelIds: [...selectedIds.value],
      labelGroupNo: batchForm.labelGroupNo.trim(),
      labelType: batchForm.labelType.trim() || undefined,
      dynamic: batchForm.dynamic,
      labelDesc: batchForm.labelDesc.trim() || undefined,
      sortOrder: Number.parseInt(batchForm.sortOrder, 10) || 0,
      dateDim: batchForm.dateDim.trim() || undefined,
      labelSourceTable: batchForm.labelSourceTable.trim() || undefined,
    });
    batchMessage.value = `已为 ${result.length} 个标签完成批量加标`;
    batchVisible.value = false;
    selectedIds.value = [];
    await loadLabels();
  } catch (error) {
    batchError.value = describeError(error).message;
  } finally {
    batchSaving.value = false;
  }
}

onMounted(() => {
  void loadLabels();
});
</script>

<template>
  <section class="md-page" data-testid="label-system-page">
    <header class="md-page__header">
      <div>
        <h2 class="md-page__title">标签体系</h2>
        <p class="md-page__subtitle">标签定义、维护与批量加标。</p>
      </div>
      <div class="portal-row">
        <button
          type="button"
          class="portal-button portal-button--primary portal-button--small"
          data-testid="create-label-button"
          @click="openCreate"
        >
          新增标签
        </button>
        <button
          type="button"
          class="portal-button portal-button--small"
          data-testid="open-batch-assign-button"
          @click="openBatchDialog"
        >
          批量加标（{{ selectedIds.length }}）
        </button>
      </div>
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
          placeholder="标签编码 / 名称"
          data-testid="label-keyword"
          @keyup.enter="onSearch"
        />
      </label>
    </QueryFilterBar>

    <div v-if="loadError" class="portal-alert portal-alert--error" data-testid="label-load-error">
      {{ loadError }}
    </div>
    <div v-if="batchMessage" class="portal-alert portal-alert--success" data-testid="batch-assign-message">
      {{ batchMessage }}
    </div>

    <FinanceTable
      :columns="columns"
      :data="rows"
      row-key="labelId"
      table-id="md-labels"
      :loading="loading"
      :height="460"
      :preference-loader="tablePreference.preferenceLoader"
      :preference-saver="tablePreference.preferenceSaver"
    >
      <template #cell-select="{ row }">
        <input
          type="checkbox"
          :checked="selectedIds.includes(row.labelId)"
          :data-testid="`select-label-${row.labelId}`"
          @click.stop
          @change="toggleSelect(row.labelId)"
        />
      </template>
      <template #cell-actions="{ row }">
        <div class="md-row-actions">
          <button
            type="button"
            class="portal-button portal-button--small"
            :data-testid="`edit-label-${row.labelId}`"
            @click.stop="openEdit(row)"
          >
            编辑
          </button>
          <button
            type="button"
            class="portal-button portal-button--small portal-button--danger"
            :data-testid="`delete-label-${row.labelId}`"
            @click.stop="askDelete(row)"
          >
            删除
          </button>
        </div>
      </template>
    </FinanceTable>

    <div class="md-pager" data-testid="label-pager">
      <span>共 {{ total }} 条，第 {{ page }} 页，已选 {{ selectedIds.length }} 项</span>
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

    <div v-if="deleteError" class="portal-alert portal-alert--error" data-testid="delete-label-error">
      <div>
        <template v-if="deleteError.code">[{{ deleteError.code }}] </template>{{ deleteError.message }}
      </div>
      <div v-if="deleteError.traceId" data-testid="delete-label-error-trace">
        traceId: {{ deleteError.traceId }}
      </div>
    </div>

    <div v-if="deleteTarget" class="portal-modal md-inline-modal" data-testid="delete-label-dialog">
      <div class="portal-modal__header">
        <h3>确认删除标签</h3>
      </div>
      <p class="portal-muted">确认删除标签 <strong>{{ deleteTarget.labelId }}</strong>？</p>
      <div class="portal-modal__footer">
        <button class="portal-button" type="button" @click="deleteTarget = null">取消</button>
        <button
          class="portal-button portal-button--danger"
          type="button"
          :disabled="deleting"
          data-testid="confirm-delete-label"
          @click="confirmDelete"
        >
          {{ deleting ? '删除中…' : '确认删除' }}
        </button>
      </div>
    </div>

    <div
      v-if="drawerVisible"
      class="portal-drawer-overlay"
      data-testid="label-drawer-overlay"
      @click.self="drawerVisible = false"
    >
      <aside class="portal-drawer" data-testid="label-edit-drawer">
        <div class="portal-drawer__header">
          <h3>{{ editingLabelId ? '编辑标签' : '新增标签' }}</h3>
          <button
            class="portal-button portal-button--ghost portal-button--small"
            type="button"
            @click="drawerVisible = false"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div class="portal-field">
            <label for="lf-id">标签编码</label>
            <input
              id="lf-id"
              v-model="form.labelId"
              class="portal-input"
              data-testid="label-form-labelId"
              :disabled="Boolean(editingLabelId)"
            />
          </div>
          <div class="portal-field">
            <label for="lf-name">标签名称</label>
            <input
              id="lf-name"
              v-model="form.labelName"
              class="portal-input"
              data-testid="label-form-labelName"
            />
          </div>
          <div class="portal-field">
            <label for="lf-type">标签类型</label>
            <input id="lf-type" v-model="form.labelType" class="portal-input" />
          </div>
          <div class="portal-field">
            <label for="lf-table">来源表</label>
            <input id="lf-table" v-model="form.labelSourceTable" class="portal-input" />
          </div>
          <div class="portal-field">
            <label for="lf-desc">描述</label>
            <input id="lf-desc" v-model="form.labelDesc" class="portal-input" />
          </div>
          <div class="portal-field">
            <label for="lf-sort">排序</label>
            <input id="lf-sort" v-model="form.sortOrder" class="portal-input" />
          </div>
          <div class="portal-field">
            <label for="lf-dateDim">日期维度</label>
            <input id="lf-dateDim" v-model="form.dateDim" class="portal-input" />
          </div>
          <div class="portal-row">
            <label class="portal-row">
              <input v-model="form.dynamic" type="checkbox" />
              <span>动态标签</span>
            </label>
          </div>
          <div v-if="formError" class="portal-alert portal-alert--error" data-testid="label-form-error">
            {{ formError }}
          </div>
        </div>
        <div class="portal-drawer__footer">
          <span class="portal-muted">标签写操作提交后触发领域事件与缓存失效</span>
          <div class="portal-row">
            <button class="portal-button" type="button" @click="drawerVisible = false">取消</button>
            <button
              class="portal-button portal-button--primary"
              type="button"
              :disabled="saving"
              data-testid="save-label-button"
              @click="submitForm"
            >
              {{ saving ? '保存中…' : '保存' }}
            </button>
          </div>
        </div>
      </aside>
    </div>

    <div
      v-if="batchVisible"
      class="portal-overlay"
      data-testid="batch-assign-dialog"
      @click.self="batchVisible = false"
    >
      <div class="portal-modal">
        <div class="portal-modal__header">
          <h3>批量加标（已选 {{ selectedIds.length }} 个标签）</h3>
        </div>
        <div class="portal-field">
          <label for="ba-group">标签分组编号</label>
          <input
            id="ba-group"
            v-model="batchForm.labelGroupNo"
            class="portal-input"
            data-testid="batch-label-group"
          />
        </div>
        <div class="portal-field">
          <label for="ba-type">标签类型</label>
          <input id="ba-type" v-model="batchForm.labelType" class="portal-input" />
        </div>
        <div class="portal-field">
          <label for="ba-desc">描述</label>
          <input id="ba-desc" v-model="batchForm.labelDesc" class="portal-input" />
        </div>
        <div class="portal-field">
          <label for="ba-sort">排序</label>
          <input id="ba-sort" v-model="batchForm.sortOrder" class="portal-input" />
        </div>
        <div class="portal-field">
          <label for="ba-dateDim">日期维度</label>
          <input id="ba-dateDim" v-model="batchForm.dateDim" class="portal-input" />
        </div>
        <div class="portal-field">
          <label for="ba-table">来源表</label>
          <input id="ba-table" v-model="batchForm.labelSourceTable" class="portal-input" />
        </div>
        <div v-if="batchError" class="portal-alert portal-alert--error" data-testid="batch-assign-error">
          {{ batchError }}
        </div>
        <div class="portal-modal__footer">
          <button class="portal-button" type="button" @click="batchVisible = false">取消</button>
          <button
            class="portal-button portal-button--primary"
            type="button"
            :disabled="batchSaving"
            data-testid="submit-batch-assign"
            @click="submitBatchAssign"
          >
            {{ batchSaving ? '提交中…' : '确认加标' }}
          </button>
        </div>
      </div>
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

.md-kpi {
  margin-bottom: 2px;
}
</style>
