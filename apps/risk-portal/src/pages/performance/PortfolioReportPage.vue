<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  DetailDrawer,
  FinanceTable,
  ImportExportBar,
  useTablePreference,
  type DetailDrawerSection,
  type FinanceTableColumn,
} from '@risk-platform/shared-ui';
import {
  createReportComment,
  describeError,
  listReportCards,
  listReportComments,
  listReportHistories,
  listReportPanels,
  listReportTemplates,
  submitReportExport,
  toSafePreviewText,
  type ReportCardView,
  type ReportCommentView,
  type ReportHistoryView,
  type ReportPanelView,
  type ReportTemplateView,
} from '../../api/performanceApi';

const panelPreference = useTablePreference('performance-report-panels');
const historyPreference = useTablePreference('performance-report-histories');
const templatePreference = useTablePreference('performance-report-templates');
const commentPreference = useTablePreference('performance-report-comments');

const loading = ref(false);
const loadError = ref<string | null>(null);

const panels = ref<ReportPanelView[]>([]);
const histories = ref<ReportHistoryView[]>([]);
const templates = ref<ReportTemplateView[]>([]);
const cards = ref<ReportCardView[]>([]);

// ------------------------------------------------------------------ safe preview
const previewVisible = ref(false);
const previewTitle = ref('');
const previewSource = ref('');
const previewMeta = ref({
  kind: '',
  id: '',
  createUser: '',
  createTime: '',
  remark: '',
});
const safePreviewText = computed(() => toSafePreviewText(previewSource.value));

const previewSections = computed<DetailDrawerSection[]>(() => {
  const meta = previewMeta.value;
  return [
    {
      key: 'meta',
      title: '报告元信息',
      fields: [
        { label: '内容类型', value: meta.kind || '-' },
        { label: '来源编号', value: meta.id || '-' },
        { label: '创建人', value: meta.createUser || '-' },
        { label: '创建时间', value: meta.createTime || '-' },
        { label: '备注', value: meta.remark || '-' },
        { label: '净化后字符数', value: safePreviewText.value.length },
      ],
    },
  ];
});

// ------------------------------------------------------------------ comments drawer
const commentVisible = ref(false);
const commentLoading = ref(false);
const commentSaving = ref(false);
const commentError = ref<string | null>(null);
const commentReportId = ref('');
const commentCardId = ref('');
const commentCardProp = ref('');
const commentInput = ref('');
const comments = ref<ReportCommentView[]>([]);

const panelColumns: FinanceTableColumn<ReportPanelView>[] = [
  { key: 'panelId', title: '面板ID', width: 160, fixed: 'left', sortable: true },
  { key: 'panelName', title: '面板名称', width: 220 },
  { key: 'panelType', title: '面板类型', width: 110 },
  { key: 'panelClassify', title: '面板分类', width: 100 },
  { key: 'relateId', title: '关联ID', width: 140 },
  { key: 'createUser', title: '创建人', width: 110 },
  { key: 'createTime', title: '创建时间', width: 180 },
  { key: 'actions', title: '操作', width: 120, fixed: 'right', sortable: false },
];

const historyColumns: FinanceTableColumn<ReportHistoryView>[] = [
  { key: 'reportId', title: '报告ID', width: 150, fixed: 'left', sortable: true },
  { key: 'panelId', title: '面板ID', width: 150 },
  { key: 'reportName', title: '报告名称', width: 220 },
  { key: 'remark', title: '备注', width: 160 },
  { key: 'createUser', title: '创建人', width: 110 },
  { key: 'createTime', title: '创建时间', width: 180 },
  { key: 'actions', title: '操作', width: 210, fixed: 'right', sortable: false },
];

const templateColumns: FinanceTableColumn<ReportTemplateView>[] = [
  { key: 'id', title: '模板ID', width: 150, fixed: 'left', sortable: true },
  { key: 'templateName', title: '模板名称', width: 180 },
  { key: 'templateType', title: '模板类型', width: 120 },
  { key: 'templatePurpose', title: '模板用途', width: 120 },
  { key: 'version', title: '版本', width: 80, align: 'right' },
  { key: 'tmCreater', title: '创建人', width: 110 },
  { key: 'tmCreateTime', title: '创建时间', width: 180 },
];

const commentColumns: FinanceTableColumn<ReportCommentView>[] = [
  { key: 'seqNo', title: '流水号', width: 140, fixed: 'left', sortable: true },
  { key: 'cardId', title: '卡片ID', width: 130 },
  { key: 'cardProp', title: '卡片属性', width: 160 },
  { key: 'comment', title: '评论内容', width: 240 },
  { key: 'createUser', title: '操作人', width: 100 },
  { key: 'createTime', title: '评论时间', width: 170 },
];

async function loadAll(): Promise<void> {
  loading.value = true;
  loadError.value = null;
  try {
    const [panelRows, historyRows, templateRows, cardRows] = await Promise.all([
      listReportPanels(),
      listReportHistories(),
      listReportTemplates(),
      listReportCards(),
    ]);
    panels.value = panelRows;
    histories.value = historyRows;
    templates.value = templateRows;
    cards.value = cardRows;
    if (!commentCardId.value && cardRows[0]?.cardId) {
      commentCardId.value = cardRows[0].cardId;
    }
  } catch (error) {
    loadError.value = describeError(error).message;
  } finally {
    loading.value = false;
  }
}

function previewPanel(row: ReportPanelView): void {
  previewVisible.value = true;
  previewTitle.value = `面板预览：${row.panelName ?? row.panelId ?? ''}`;
  previewSource.value = row.content ?? '';
  previewMeta.value = {
    kind: '报告面板',
    id: String(row.panelId ?? '-'),
    createUser: String(row.createUser ?? '-'),
    createTime: String(row.createTime ?? '-'),
    remark: String(row.panelType ?? '-'),
  };
}

function previewHistory(row: ReportHistoryView): void {
  previewVisible.value = true;
  previewTitle.value = `历史报告预览：${row.reportName ?? row.reportId ?? ''}`;
  previewSource.value = row.content ?? '';
  previewMeta.value = {
    kind: '历史报告快照',
    id: String(row.reportId ?? '-'),
    createUser: String(row.createUser ?? '-'),
    createTime: String(row.createTime ?? '-'),
    remark: String(row.remark ?? '-'),
  };
}

function closePreview(): void {
  previewVisible.value = false;
  previewTitle.value = '';
  previewSource.value = '';
}

function onPreviewModelChange(visible: boolean): void {
  if (!visible) {
    closePreview();
  }
}

async function loadComments(): Promise<void> {
  if (!commentCardId.value) {
    comments.value = [];
    return;
  }
  commentLoading.value = true;
  commentError.value = null;
  try {
    comments.value = await listReportComments(
      commentCardId.value,
      commentReportId.value || undefined,
    );
  } catch (error) {
    comments.value = [];
    commentError.value = describeError(error).message;
  } finally {
    commentLoading.value = false;
  }
}

async function openComments(row: ReportHistoryView): Promise<void> {
  commentVisible.value = true;
  commentError.value = null;
  commentReportId.value = row.reportId ?? '';
  commentCardProp.value = `${row.panelId ?? 'panel'}-${row.reportId ?? 'report'}`;
  if (!commentCardId.value && cards.value[0]?.cardId) {
    commentCardId.value = cards.value[0].cardId;
  }
  await loadComments();
}

async function submitComment(): Promise<void> {
  commentError.value = null;
  if (!commentCardId.value) {
    commentError.value = '请选择评论卡片';
    return;
  }
  if (!commentInput.value.trim()) {
    commentError.value = '评论内容不能为空';
    return;
  }
  commentSaving.value = true;
  try {
    await createReportComment(commentCardId.value, {
      reportId: commentReportId.value || undefined,
      cardProp: commentCardProp.value || undefined,
      comment: commentInput.value.trim(),
    });
    commentInput.value = '';
    await loadComments();
  } catch (error) {
    commentError.value = describeError(error).message;
  } finally {
    commentSaving.value = false;
  }
}

function exportHandler(): Promise<Record<string, unknown>> {
  return submitReportExport({
    exportType: 'REPORT',
    fileType: 'CSV',
    exportName: '组合报告明细导出',
  });
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <section class="rp-page" data-testid="portfolio-report-page">
    <header class="rp-page__header">
      <div>
        <h2 class="rp-page__title">组合报告工作台</h2>
        <p class="rp-page__subtitle">面板、模板、历史报告快照、安全预览、评论与异步导出</p>
      </div>
    </header>

    <div v-if="loadError" class="portal-alert portal-alert--error" data-testid="report-load-error">
      {{ loadError }}
    </div>

    <section class="rp-section">
      <div class="rp-section__title">报告面板</div>
      <div data-testid="report-panel-table">
        <FinanceTable
          :columns="panelColumns"
          :data="panels"
          row-key="panelId"
          table-id="performance-report-panels"
          :loading="loading"
          :height="240"
          :preference-loader="panelPreference.preferenceLoader"
          :preference-saver="panelPreference.preferenceSaver"
        >
          <template #cell-actions="{ row }">
            <button
              type="button"
              class="portal-button portal-button--small"
              :data-testid="`preview-report-panel-${row.panelId}`"
              @click.stop="previewPanel(row)"
            >
              安全预览
            </button>
          </template>
        </FinanceTable>
      </div>
    </section>

    <section class="rp-section">
      <div class="rp-section__title">历史报告快照</div>
      <div data-testid="report-history-table">
        <FinanceTable
          :columns="historyColumns"
          :data="histories"
          row-key="reportId"
          table-id="performance-report-histories"
          :loading="loading"
          :height="260"
          :preference-loader="historyPreference.preferenceLoader"
          :preference-saver="historyPreference.preferenceSaver"
        >
          <template #cell-actions="{ row }">
            <button
              type="button"
              class="portal-button portal-button--small"
              :data-testid="`preview-report-history-${row.reportId}`"
              @click.stop="previewHistory(row)"
            >
              安全预览
            </button>
            <button
              type="button"
              class="portal-button portal-button--small"
              :data-testid="`open-report-comments-${row.reportId}`"
              @click.stop="openComments(row)"
            >
              评论
            </button>
          </template>
        </FinanceTable>
      </div>
    </section>

    <div v-if="previewVisible" data-testid="report-preview">
      <DetailDrawer
        :model-value="previewVisible"
        title="报告安全预览"
        :entity-id="previewMeta.id"
        :subtitle="previewTitle"
        :status="'已净化'"
        status-type="success"
        :width="700"
        :sections="previewSections"
        @update:model-value="onPreviewModelChange"
      >
        <template #header-extra>
          <button
            type="button"
            class="portal-button portal-button--small"
            data-testid="close-report-preview"
            @click="closePreview"
          >
            关闭预览
          </button>
        </template>
        <div class="rp-preview__hint">
          安全预览：仅展示经白名单净化后的纯文本内容，不执行任何脚本或事件属性。
        </div>
        <pre class="rp-preview__text" data-testid="report-preview-text">{{ safePreviewText }}</pre>
      </DetailDrawer>
    </div>

    <section class="rp-section">
      <div class="rp-section__header">
        <div class="rp-section__title">报告模板与导出</div>
        <div class="rp-section__export">
          <ImportExportBar
            :can-import="false"
            :show-template="false"
            export-label="异步导出报告"
            export-title="组合报告明细导出"
            :export-handler="exportHandler"
          />
        </div>
      </div>
      <div data-testid="report-template-table">
        <FinanceTable
          :columns="templateColumns"
          :data="templates"
          row-key="id"
          table-id="performance-report-templates"
          :loading="loading"
          :height="240"
          :preference-loader="templatePreference.preferenceLoader"
          :preference-saver="templatePreference.preferenceSaver"
        />
      </div>
    </section>

    <div
      v-if="commentVisible"
      class="portal-drawer-overlay"
      data-testid="report-comment-overlay"
      @click.self="commentVisible = false"
    >
      <aside class="portal-drawer" data-testid="report-comment-drawer">
        <div class="portal-drawer__header">
          <h3>报告评论：{{ commentReportId }}</h3>
          <button
            type="button"
            class="portal-button portal-button--ghost portal-button--small"
            data-testid="close-report-comments"
            @click="commentVisible = false"
          >
            关闭
          </button>
        </div>
        <div class="portal-drawer__body">
          <div v-if="commentError" class="portal-alert portal-alert--error" data-testid="report-comment-error">
            {{ commentError }}
          </div>
          <div class="rp-comment-form">
            <label class="rp-filter-field">
              <span>评论卡片</span>
              <select
                v-model="commentCardId"
                class="portal-input"
                data-testid="report-comment-card"
              >
                <option value="">请选择卡片</option>
                <option v-for="card in cards" :key="card.cardId" :value="card.cardId">
                  {{ card.cardName || card.cardId }}
                </option>
              </select>
            </label>
            <label class="rp-filter-field">
              <span>评论内容</span>
              <input
                v-model="commentInput"
                class="portal-input"
                type="text"
                data-testid="report-comment-input"
                @keyup.enter="submitComment"
              />
            </label>
            <div class="rp-comment-form__actions">
              <button
                type="button"
                class="portal-button portal-button--primary portal-button--small"
                :disabled="commentSaving"
                data-testid="submit-report-comment"
                @click="submitComment"
              >
                {{ commentSaving ? '提交中…' : '提交评论' }}
              </button>
            </div>
          </div>
          <div data-testid="report-comment-list">
            <FinanceTable
              :columns="commentColumns"
              :data="comments"
              row-key="seqNo"
              table-id="performance-report-comments"
              :loading="commentLoading"
              :height="320"
              :preference-loader="commentPreference.preferenceLoader"
              :preference-saver="commentPreference.preferenceSaver"
            />
          </div>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.rp-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.rp-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.rp-page__title {
  margin: 0;
  font-size: 17px;
}

.rp-page__subtitle {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.rp-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.rp-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.rp-section__title {
  font-size: 13px;
  font-weight: 600;
}

.rp-section__export {
  min-width: 260px;
}

.rp-preview__hint {
  padding: 8px 10px;
  border-left: 3px solid var(--fin-primary);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface-muted);
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.rp-preview__text {
  margin: 0;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-bg);
  color: var(--fin-text);
  font-family: var(--fin-font-mono);
  font-size: 12.5px;
  line-height: 20px;
  white-space: pre-wrap;
  word-break: break-word;
}

.rp-filter-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.rp-comment-form {
  display: grid;
  grid-template-columns: 1fr 1.5fr auto;
  gap: 8px;
  align-items: end;
  margin-bottom: 12px;
}

.rp-comment-form__actions {
  display: flex;
  align-items: flex-end;
}
</style>
