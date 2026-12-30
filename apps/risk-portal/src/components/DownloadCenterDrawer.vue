<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useTaskProgress } from '@risk-platform/shared-ui';
import {
  cancelDownload,
  fetchDownloads,
  pageDownloadRecords,
  type DownloadRecord,
} from '../api/portalApi';

const props = defineProps<{
  modelValue: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
}>();

const records = ref<DownloadRecord[]>([]);
const loading = ref(false);
const errorMessage = ref<string | null>(null);
const page = ref(1);
const pageSize = ref(10);
const total = ref(0);
const totalPages = ref(0);
const cancelingId = ref<string | null>(null);
const trackedTaskId = ref('');
const notifications = ref<string[]>([]);

const TERMINAL_STATES = new Set([
  'SUCCEEDED',
  'SUCCESS',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
  'CANCELED',
  'TIMEOUT',
  'ERROR',
]);

function isActive(record: DownloadRecord): boolean {
  const status = (record.status ?? '').toUpperCase();
  return status.length > 0 && !TERMINAL_STATES.has(status);
}

function isSuccess(record: DownloadRecord): boolean {
  return ['SUCCEEDED', 'SUCCESS', 'COMPLETED'].includes((record.status ?? '').toUpperCase());
}

function downloadHref(record: DownloadRecord): string | null {
  if (!isSuccess(record)) {
    return null;
  }
  const href = record.reusltFile || record.resultFile;
  return href && href.trim() ? href.trim() : null;
}

function statusClass(status: string | null): string {
  const normalized = (status ?? '').toUpperCase();
  if (['SUCCEEDED', 'SUCCESS', 'COMPLETED'].includes(normalized)) {
    return 'portal-tag portal-tag--success';
  }
  if (['FAILED', 'ERROR', 'TIMEOUT'].includes(normalized)) {
    return 'portal-tag portal-tag--danger';
  }
  if (['CANCELLED', 'CANCELED'].includes(normalized)) {
    return 'portal-tag';
  }
  return 'portal-tag portal-tag--warning';
}

function clampPercent(value: number | null | undefined): number {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return Math.max(0, Math.min(100, numeric));
}

const {
  state: progressState,
  connected,
  events: progressEvents,
  start: startProgress,
  stop: stopProgress,
} = useTaskProgress({
  taskId: () => trackedTaskId.value,
  onEvent: (event) => {
    if (!event.taskId) {
      return;
    }
    records.value = records.value.map((record) => {
      if (record.taskId !== event.taskId) {
        return record;
      }
      return {
        ...record,
        status: event.state ?? record.status,
        currentProgress:
          typeof event.progressPercent === 'number'
            ? String(event.progressPercent)
            : record.currentProgress,
      };
    });
  },
  onTerminal: (event) => {
    if (event.taskId) {
      notifications.value = [
        `任务 ${event.taskId} 已进入终态：${event.state ?? 'TERMINAL'}`,
        ...notifications.value,
      ].slice(0, 5);
    }
    void load();
  },
});

const totalLabel = computed(() => {
  if (totalPages.value <= 1) {
    return `共 ${total.value} 条`;
  }
  return `第 ${page.value} / ${totalPages.value} 页 · 共 ${total.value} 条`;
});

function recordProgress(record: DownloadRecord): number {
  if (record.taskId === trackedTaskId.value) {
    if (progressState.value.state || progressState.value.terminal) {
      return clampPercent(progressState.value.progressPercent);
    }
  }
  const raw = record.currentProgress;
  if (raw !== null && raw !== undefined && raw !== '') {
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      return clampPercent(parsed);
    }
  }
  return isActive(record) ? 5 : 0;
}

async function load(targetPage = page.value): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const result = await fetchDownloads(targetPage, pageSize.value);
    const list = pageDownloadRecords(result);
    records.value = list;
    total.value = result?.total ?? list.length;
    page.value = result?.page ?? targetPage;
    pageSize.value = result?.pageSize ?? pageSize.value;
    totalPages.value =
      result?.totalPages ?? (total.value === 0 ? 0 : Math.ceil(total.value / pageSize.value));

    const trackedStillActive = list.some(
      (record) => record.taskId === trackedTaskId.value && isActive(record),
    );
    if (!trackedStillActive) {
      const nextActive = list.find(isActive);
      trackedTaskId.value = nextActive?.taskId ?? '';
    } else if (progressState.value.terminal) {
      startProgress();
    }
  } catch (error) {
    records.value = [];
    errorMessage.value = error instanceof Error ? error.message : String(error);
  } finally {
    loading.value = false;
  }
}

async function handleCancel(record: DownloadRecord): Promise<void> {
  if (!record.taskId) {
    return;
  }
  cancelingId.value = record.taskId;
  errorMessage.value = null;
  try {
    await cancelDownload(record.taskId);
    notifications.value = [`已提交中止请求：${record.taskId}`, ...notifications.value].slice(0, 5);
    await load();
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error);
  } finally {
    cancelingId.value = null;
  }
}

function close(): void {
  emit('update:modelValue', false);
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      notifications.value = [];
      void load(1);
    } else {
      stopProgress();
    }
  },
  { immediate: true },
);
</script>

<template>
  <div v-if="modelValue" class="portal-drawer-overlay" data-testid="download-drawer" @click.self="close">
    <aside class="portal-drawer">
      <header class="portal-drawer__header">
        <div class="portal-row">
          <h3>下载中心</h3>
          <span class="portal-tag" :class="connected ? 'portal-tag--success' : ''">
            {{ connected ? 'SSE 已连接' : 'SSE 待机' }}
          </span>
        </div>
        <button class="portal-button portal-button--ghost portal-button--small" type="button" @click="close">
          关闭
        </button>
      </header>

      <div class="portal-drawer__body">
        <div v-if="errorMessage" class="portal-alert portal-alert--error">{{ errorMessage }}</div>

        <div v-if="notifications.length > 0" class="portal-notice-list" data-testid="download-notices">
          <div v-for="(notice, index) in notifications" :key="index">{{ notice }}</div>
        </div>

        <div v-if="trackedTaskId" class="portal-download-item" data-testid="download-sse-progress">
          <div class="portal-download-item__head">
            <span class="portal-download-item__title">实时跟踪：{{ trackedTaskId }}</span>
            <span class="portal-tag">{{ progressState.state || 'WAITING' }}</span>
          </div>
          <div class="portal-muted">
            已接收 {{ progressEvents.length }} 条 SSE 事件 ·
            {{ progressState.phase || '阶段待定' }}
          </div>
          <div class="portal-progress-row">
            <div class="portal-progress" data-testid="download-sse-progress-bar">
              <div
                class="portal-progress__bar"
                :style="{ width: `${clampPercent(progressState.progressPercent)}%` }"
              ></div>
            </div>
            <span class="portal-progress__text fin-tabular-nums">
              {{ clampPercent(progressState.progressPercent) }}%
            </span>
          </div>
        </div>

        <div v-if="loading" class="portal-muted">正在加载下载任务…</div>
        <div v-else-if="records.length === 0" class="portal-muted" data-testid="download-empty">
          暂无下载与导出任务
        </div>

        <article
          v-for="record in records"
          :key="record.taskId"
          class="portal-download-item"
          :data-testid="`download-item-${record.taskId}`"
        >
          <div class="portal-download-item__head">
            <span class="portal-download-item__title">
              {{ record.name || record.fileName || record.taskId }}
            </span>
            <span :class="statusClass(record.status)">{{ record.status || 'UNKNOWN' }}</span>
          </div>
          <div class="portal-muted">
            任务 ID：{{ record.taskId }} · 类型：{{ record.taskType || '-' }} · 来源：{{ record.source || '-' }}
          </div>
          <div class="portal-muted">
            文件：{{ record.fileName || record.reusltFile || record.resultFile || '-' }} ·
            更新：{{ record.updatedAt || record.createdAt || '-' }}
          </div>
          <div v-if="isActive(record)" class="portal-progress-row">
            <div class="portal-progress" :data-testid="`download-progress-${record.taskId}`">
              <div
                class="portal-progress__bar"
                :style="{ width: `${recordProgress(record)}%` }"
              ></div>
            </div>
            <span class="portal-progress__text fin-tabular-nums">
              {{ recordProgress(record) }}%
            </span>
          </div>
          <div v-if="record.errorMessage" class="portal-error">{{ record.errorMessage }}</div>
          <div class="portal-row portal-download-item__actions">
            <a
              v-if="downloadHref(record)"
              class="portal-button portal-button--small portal-button--primary portal-download-link"
              :href="downloadHref(record) || '#'"
              :download="record.fileName || undefined"
              :data-testid="`download-file-${record.taskId}`"
            >
              立即下载
            </a>
            <button
              v-if="isActive(record)"
              class="portal-button portal-button--small portal-button--danger"
              type="button"
              :disabled="cancelingId === record.taskId"
              :data-testid="`download-cancel-${record.taskId}`"
              @click="handleCancel(record)"
            >
              {{ cancelingId === record.taskId ? '中止中…' : '中止任务' }}
            </button>
          </div>
        </article>
      </div>

      <footer class="portal-drawer__footer">
        <span class="portal-muted">{{ totalLabel }}</span>
        <div class="portal-row">
          <button
            class="portal-button portal-button--small"
            type="button"
            :disabled="page <= 1 || loading"
            data-testid="download-prev"
            @click="load(page - 1)"
          >
            上一页
          </button>
          <button
            class="portal-button portal-button--small"
            type="button"
            :disabled="page >= totalPages || loading"
            data-testid="download-next"
            @click="load(page + 1)"
          >
            下一页
          </button>
          <button
            class="portal-button portal-button--small"
            type="button"
            :disabled="loading"
            @click="load(page)"
          >
            刷新
          </button>
        </div>
      </footer>
    </aside>
  </div>
</template>

<style scoped>
.portal-download-item {
  border-left: 3px solid var(--fin-border-strong);
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.portal-download-item:hover {
  border-left-color: var(--fin-primary);
  box-shadow: var(--fin-shadow-sm);
}

.portal-download-item__head :deep(.portal-tag) {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.portal-progress-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}

.portal-progress-row .portal-progress {
  flex: 1;
  margin-top: 0;
}

.portal-progress__bar {
  background: linear-gradient(90deg, var(--fin-primary), color-mix(in srgb, var(--fin-primary) 70%, #fff));
}

.portal-progress__text {
  min-width: 38px;
  text-align: right;
  color: var(--fin-text-secondary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.portal-download-item__actions {
  margin-top: 8px;
  justify-content: flex-end;
}

.portal-download-link {
  text-decoration: none;
}

.portal-drawer__header {
  background: var(--fin-surface-muted);
}

.portal-drawer__footer {
  background: var(--fin-surface-muted);
}
</style>
