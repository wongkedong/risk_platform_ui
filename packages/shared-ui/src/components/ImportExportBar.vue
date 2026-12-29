<script lang="ts">
export interface ImportErrorRow {
  rowNo?: number;
  field?: string;
  reason: string;
}

export interface ImportOutcome {
  success: boolean;
  totalRows: number;
  successRows: number;
  failedRows: number;
  importedPortIds: string[];
  errors: ImportErrorRow[];
}

export interface ExportOutcome {
  taskId?: string;
  state?: string;
  [key: string]: unknown;
}
</script>

<script setup lang="ts">
import { computed, ref } from 'vue';

const props = withDefaults(
  defineProps<{
    integrationEnabled?: boolean;
    canImport?: boolean;
    canExport?: boolean;
    showTemplate?: boolean;
    disabled?: boolean;
    templateLabel?: string;
    importLabel?: string;
    exportLabel?: string;
    exportTitle?: string;
    accept?: string;
    templateHandler?: () => Promise<void> | void;
    uploadHandler?: (file: File) => Promise<unknown>;
    exportHandler?: () => Promise<unknown> | void;
  }>(),
  {
    integrationEnabled: true,
    canImport: true,
    canExport: true,
    showTemplate: true,
    disabled: false,
    templateLabel: '下载导入模板',
    importLabel: 'Excel 导入',
    exportLabel: '异步导出',
    exportTitle: '产品基本信息导出',
    accept: '.xlsx,.xls',
  },
);

const emit = defineEmits<{
  (e: 'imported', outcome: ImportOutcome): void;
  (e: 'export-submitted', outcome: ExportOutcome): void;
}>();

const visible = computed(() => props.integrationEnabled);
const showTemplateButton = computed(() => props.integrationEnabled && props.showTemplate);
const showImportButton = computed(() => props.integrationEnabled && props.canImport);
const showExportButton = computed(() => props.integrationEnabled && props.canExport);

const templateBusy = ref(false);
const exportBusy = ref(false);
const actionError = ref<string | null>(null);
const exportNotice = ref<string | null>(null);
const exportError = ref<string | null>(null);

const dialogVisible = ref(false);
const selectedFile = ref<File | null>(null);
const uploadBusy = ref(false);
const uploadError = ref<string | null>(null);
const uploadTraceId = ref<string | null>(null);
const uploadOutcome = ref<ImportOutcome | null>(null);

function resetUploadResult(): void {
  uploadError.value = null;
  uploadTraceId.value = null;
  uploadOutcome.value = null;
}

function openImportDialog(): void {
  selectedFile.value = null;
  resetUploadResult();
  dialogVisible.value = true;
}

function closeImportDialog(): void {
  if (uploadBusy.value) {
    return;
  }
  dialogVisible.value = false;
}

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement | null;
  const file = input?.files && input.files.length > 0 ? input.files[0] : null;
  selectedFile.value = file;
  resetUploadResult();
}

function parseRowNo(text: string | undefined | null): number | undefined {
  if (!text) {
    return undefined;
  }
  const match = /第\s*(\d+)\s*行/.exec(text);
  if (!match) {
    return undefined;
  }
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function mapErrorDetails(details: unknown): ImportErrorRow[] {
  if (!Array.isArray(details)) {
    return [];
  }
  return details.map((detail) => {
    const item = (detail ?? {}) as Record<string, unknown>;
    const reasonText = typeof item.reason === 'string' ? item.reason : String(item.reason ?? '');
    const rowFromReason = parseRowNo(reasonText);
    const rowFromField = typeof item.rowNo === 'number' ? item.rowNo : undefined;
    const field = typeof item.field === 'string' ? item.field : undefined;
    const reason = reasonText.replace(/^第\s*\d+\s*行[:：]\s*/, '') || reasonText || '导入失败';
    return {
      rowNo: rowFromField ?? rowFromReason,
      field,
      reason,
    };
  });
}

function normalizeOutcome(raw: unknown): ImportOutcome {
  const value = (raw ?? {}) as Record<string, unknown>;
  const source =
    value.result && typeof value.result === 'object'
      ? (value.result as Record<string, unknown>)
      : value;
  const errors = Array.isArray(source.errors)
    ? mapErrorDetails(source.errors)
    : Array.isArray(source.details)
      ? mapErrorDetails(source.details)
      : [];
  const importedPortIds = Array.isArray(source.importedPortIds)
    ? source.importedPortIds.map((item) => String(item))
    : [];
  const totalRows = Number(source.totalRows ?? errors.length ?? 0);
  const successRows = Number(source.successRows ?? 0);
  const failedRows = Number(source.failedRows ?? errors.length ?? 0);
  const success =
    typeof source.success === 'boolean' ? source.success : errors.length === 0 && failedRows === 0;
  return {
    success: success && errors.length === 0,
    totalRows: Number.isFinite(totalRows) ? totalRows : 0,
    successRows: Number.isFinite(successRows) ? successRows : 0,
    failedRows: Number.isFinite(failedRows) ? failedRows : errors.length,
    importedPortIds,
    errors,
  };
}

function extractThrownErrors(error: unknown): ImportErrorRow[] {
  const value = (error ?? {}) as Record<string, unknown>;
  if (Array.isArray(value.details)) {
    return mapErrorDetails(value.details);
  }
  const data = value.data as Record<string, unknown> | undefined;
  if (data && Array.isArray(data.errors)) {
    return mapErrorDetails(data.errors);
  }
  if (Array.isArray(value.errors)) {
    return mapErrorDetails(value.errors);
  }
  return [];
}

async function submitImport(): Promise<void> {
  if (!selectedFile.value || !props.uploadHandler) {
    uploadError.value = '请选择要导入的 Excel 文件';
    return;
  }
  uploadBusy.value = true;
  resetUploadResult();
  try {
    const response = await props.uploadHandler(selectedFile.value);
    const outcome = normalizeOutcome(response);
    uploadOutcome.value = outcome;
    if (!outcome.success) {
      uploadError.value = '导入数据校验失败，请修正错误明细后重新上传';
    } else {
      emit('imported', outcome);
    }
  } catch (error) {
    const value = (error ?? {}) as Record<string, unknown>;
    const outcome = normalizeOutcome(value);
    uploadOutcome.value = {
      ...outcome,
      success: false,
      errors: outcome.errors.length > 0 ? outcome.errors : extractThrownErrors(error),
    };
    uploadError.value =
      error instanceof Error && error.message
        ? error.message
        : typeof value.message === 'string'
          ? value.message
          : '导入失败';
    uploadTraceId.value = typeof value.traceId === 'string' && value.traceId ? value.traceId : null;
  } finally {
    uploadBusy.value = false;
  }
}

async function downloadTemplate(): Promise<void> {
  if (!props.templateHandler) {
    return;
  }
  actionError.value = null;
  templateBusy.value = true;
  try {
    await props.templateHandler();
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : String(error);
  } finally {
    templateBusy.value = false;
  }
}

async function submitExport(): Promise<void> {
  if (!props.exportHandler) {
    return;
  }
  exportError.value = null;
  exportNotice.value = null;
  exportBusy.value = true;
  try {
    const raw = await props.exportHandler();
    const outcome = (raw ?? {}) as ExportOutcome;
    const taskId = typeof outcome.taskId === 'string' && outcome.taskId ? outcome.taskId : '';
    exportNotice.value = taskId
      ? `导出任务已提交（任务号：${taskId}），请前往右上角下载中心查看进度与结果。`
      : '导出任务已提交，请前往右上角下载中心查看进度与结果。';
    emit('export-submitted', outcome);
  } catch (error) {
    exportError.value = error instanceof Error ? error.message : String(error);
  } finally {
    exportBusy.value = false;
  }
}

const uploadErrors = computed<ImportErrorRow[]>(() => uploadOutcome.value?.errors ?? []);
</script>

<template>
  <div
    v-if="visible"
    class="fin-import-export"
    data-testid="import-export-bar"
  >
    <div class="fin-import-export__bar">
      <button
        v-if="showTemplateButton"
        type="button"
        class="fin-import-export__button"
        data-testid="download-import-template"
        :disabled="disabled || templateBusy"
        @click="downloadTemplate"
      >
        {{ templateBusy ? '生成模板中…' : templateLabel }}
      </button>
      <button
        v-if="showImportButton"
        type="button"
        class="fin-import-export__button"
        data-testid="open-import-dialog"
        :disabled="disabled || !uploadHandler"
        @click="openImportDialog"
      >
        {{ importLabel }}
      </button>
      <button
        v-if="showExportButton"
        type="button"
        class="fin-import-export__button fin-import-export__button--primary"
        data-testid="import-export-export-button"
        :disabled="disabled || exportBusy || !exportHandler"
        @click="submitExport"
      >
        {{ exportBusy ? '提交中…' : exportLabel }}
      </button>
    </div>

    <div
      v-if="actionError"
      class="fin-import-export__alert fin-import-export__alert--error"
      data-testid="import-export-action-error"
    >
      {{ actionError }}
    </div>
    <div
      v-if="exportError"
      class="fin-import-export__alert fin-import-export__alert--error"
      data-testid="async-export-error"
    >
      导出任务提交失败：{{ exportError }}
    </div>
    <div
      v-if="exportNotice"
      class="fin-import-export__alert fin-import-export__alert--success"
      data-testid="async-export-notice"
    >
      {{ exportNotice }}
    </div>

    <div
      v-if="dialogVisible"
      class="fin-import-export__overlay"
      data-testid="import-upload-dialog"
      @click.self="closeImportDialog"
    >
      <div class="fin-import-export__dialog">
        <header class="fin-import-export__dialog-header">
          <h3>Excel 批量导入</h3>
          <button
            type="button"
            class="fin-import-export__close"
            aria-label="关闭"
            data-testid="close-import-dialog"
            @click="closeImportDialog"
          >
            ×
          </button>
        </header>

        <div class="fin-import-export__dialog-body">
          <p class="fin-import-export__hint">
            请先下载导入模板，按模板列填写后上传（支持 {{ accept }}）。
          </p>
          <input
            type="file"
            class="fin-import-export__file"
            data-testid="import-file-input"
            :accept="accept"
            :disabled="uploadBusy"
            @change="onFileChange"
          />
          <div v-if="selectedFile" class="fin-import-export__file-name" data-testid="import-file-name">
            已选择：{{ selectedFile.name }}
          </div>

          <div
            v-if="uploadError"
            class="fin-import-export__alert fin-import-export__alert--error"
            data-testid="import-error-message"
          >
            <div>{{ uploadError }}</div>
            <div v-if="uploadTraceId" data-testid="import-error-trace-id">
              traceId: {{ uploadTraceId }}
            </div>
          </div>

          <div
            v-if="uploadOutcome"
            class="fin-import-export__summary"
            data-testid="import-result-summary"
          >
            共 {{ uploadOutcome.totalRows }} 行，成功 {{ uploadOutcome.successRows }} 行，失败
            {{ uploadOutcome.failedRows }} 行。
          </div>

          <div
            v-if="uploadErrors.length > 0"
            class="fin-import-export__errors"
            data-testid="import-error-details"
          >
            <div class="fin-import-export__errors-title">校验错误明细</div>
            <table class="fin-import-export__error-table" data-testid="import-error-table">
              <thead>
                <tr>
                  <th>行号</th>
                  <th>字段</th>
                  <th>错误原因</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(item, index) in uploadErrors" :key="index">
                  <td>{{ item.rowNo ?? '-' }}</td>
                  <td>{{ item.field || '-' }}</td>
                  <td>{{ item.reason }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <footer class="fin-import-export__dialog-footer">
          <button
            type="button"
            class="fin-import-export__button"
            :disabled="uploadBusy"
            @click="closeImportDialog"
          >
            关闭
          </button>
          <button
            type="button"
            class="fin-import-export__button fin-import-export__button--primary"
            data-testid="import-submit"
            :disabled="uploadBusy || !selectedFile"
            @click="submitImport"
          >
            {{ uploadBusy ? '上传校验中…' : '上传并导入' }}
          </button>
        </footer>
      </div>
    </div>
  </div>
</template>

<style scoped>
.fin-import-export {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.fin-import-export__bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.fin-import-export__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--fin-border-strong);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface);
  color: var(--fin-text);
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}

.fin-import-export__button:hover:not(:disabled) {
  border-color: var(--fin-primary);
  color: var(--fin-primary);
}

.fin-import-export__button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.fin-import-export__button--primary {
  border-color: var(--fin-primary);
  background: var(--fin-primary);
  color: #fff;
}

.fin-import-export__button--primary:hover:not(:disabled) {
  color: #fff;
  filter: brightness(1.06);
}

.fin-import-export__alert {
  padding: 8px 10px;
  border-radius: var(--fin-radius-sm);
  font-size: 12px;
  line-height: 18px;
}

.fin-import-export__alert--error {
  border: 1px solid #f3c4c0;
  background: #fff5f4;
  color: var(--fin-danger);
}

.fin-import-export__alert--success {
  border: 1px solid color-mix(in srgb, var(--fin-success) 35%, transparent);
  background: color-mix(in srgb, var(--fin-success) 10%, transparent);
  color: var(--fin-success);
}

.fin-import-export__overlay {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgb(15 20 29 / 42%);
}

.fin-import-export__dialog {
  width: 640px;
  max-width: 100%;
  max-height: 82vh;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--fin-border);
  border-radius: 8px;
  background: var(--fin-surface);
  box-shadow: var(--fin-shadow-md);
}

.fin-import-export__dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--fin-border);
}

.fin-import-export__dialog-header h3 {
  margin: 0;
  font-size: 15px;
}

.fin-import-export__close {
  border: 0;
  background: transparent;
  color: var(--fin-text-secondary);
  font-size: 18px;
  cursor: pointer;
}

.fin-import-export__dialog-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  overflow: auto;
}

.fin-import-export__hint {
  margin: 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.fin-import-export__file {
  font-size: 12px;
}

.fin-import-export__file-name {
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.fin-import-export__summary {
  padding: 8px 10px;
  border-radius: var(--fin-radius-sm);
  border: 1px solid var(--fin-border);
  background: var(--fin-surface-muted);
  font-size: 12px;
}

.fin-import-export__errors {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.fin-import-export__errors-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--fin-danger);
}

.fin-import-export__error-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.fin-import-export__error-table th,
.fin-import-export__error-table td {
  padding: 6px 8px;
  border: 1px solid var(--fin-border);
  text-align: left;
  vertical-align: top;
}

.fin-import-export__error-table th {
  background: var(--fin-surface-muted);
  color: var(--fin-text-secondary);
  font-weight: 600;
}

.fin-import-export__dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 16px;
  border-top: 1px solid var(--fin-border);
}
</style>
