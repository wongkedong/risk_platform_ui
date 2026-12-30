<script setup lang="ts">
import { computed } from 'vue';
import type { DetailDrawerSection, StatusTagType } from './FinanceTable.types';

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    title?: string;
    entityId?: string | null;
    subtitle?: string;
    status?: string | null;
    statusLabel?: string;
    statusType?: StatusTagType;
    width?: number | string;
    loading?: boolean;
    closeOnOverlay?: boolean;
    showFooter?: boolean;
    showCancel?: boolean;
    showConfirm?: boolean;
    cancelText?: string;
    confirmText?: string;
    sections?: DetailDrawerSection[];
    emptyText?: string;
  }>(),
  {
    title: '详情',
    entityId: null,
    subtitle: '',
    status: null,
    statusType: 'info',
    width: 560,
    loading: false,
    closeOnOverlay: true,
    showFooter: false,
    showCancel: false,
    showConfirm: false,
    cancelText: '取消',
    confirmText: '确定',
    sections: () => [],
    emptyText: '暂无详情数据',
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'close'): void;
  (e: 'confirm'): void;
}>();

const resolvedWidth = computed(() => {
  const width = props.width;
  if (typeof width === 'number') {
    return `min(${width}px, 94vw)`;
  }
  return width.includes('px') || width.includes('%') || width.includes('vw')
    ? width
    : `min(${width}, 94vw)`;
});

const showStatus = computed(() => Boolean(props.status || props.statusLabel));
const hasFooter = computed(
  () =>
    props.showFooter ||
    props.showCancel ||
    props.showConfirm ||
    Boolean(props.showConfirm || props.showCancel),
);

function close(): void {
  emit('update:modelValue', false);
  emit('close');
}

function onOverlayClick(): void {
  if (props.closeOnOverlay) {
    close();
  }
}

function formatValue(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '-';
  }
  return String(value);
}
</script>

<template>
  <div
    v-if="modelValue"
    class="fin-detail-drawer-overlay"
    data-testid="detail-drawer"
    @click.self="onOverlayClick"
  >
    <aside
      class="fin-detail-drawer"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      :style="{ width: resolvedWidth }"
    >
      <header class="fin-detail-drawer__header">
        <div class="fin-detail-drawer__identity">
          <div class="fin-detail-drawer__title-row">
            <h3 class="fin-detail-drawer__title">{{ title }}</h3>
            <span
              v-if="showStatus"
              class="fin-detail-drawer__status"
              :class="`fin-detail-drawer__status--${statusType}`"
              data-testid="detail-drawer-status"
            >
              <slot name="status" :status="status" :label="statusLabel">
                {{ statusLabel || status }}
              </slot>
            </span>
          </div>
          <div
            v-if="entityId || subtitle"
            class="fin-detail-drawer__subtitle"
          >
            <span
              v-if="entityId"
              class="fin-detail-drawer__entity fin-tabular-nums"
              data-testid="detail-drawer-entity"
            >
              {{ entityId }}
            </span>
            <span v-if="subtitle">{{ subtitle }}</span>
          </div>
        </div>
        <div class="fin-detail-drawer__header-extra">
          <slot name="header-extra" />
          <button
            type="button"
            class="fin-detail-drawer__close"
            aria-label="关闭详情抽屉"
            data-testid="detail-drawer-close"
            @click="close"
          >
            ×
          </button>
        </div>
      </header>

      <div class="fin-detail-drawer__body">
        <div
          v-if="loading"
          class="fin-detail-drawer__loading"
          data-testid="detail-drawer-loading"
        >
          正在加载详情…
        </div>
        <template v-else>
          <section
            v-for="(section, sectionIndex) in sections"
            :key="section.key || sectionIndex"
            class="fin-detail-drawer__section"
            data-testid="detail-drawer-section"
          >
            <h4 class="fin-detail-drawer__section-title">{{ section.title }}</h4>
            <dl class="fin-detail-drawer__grid">
              <div
                v-for="(field, fieldIndex) in section.fields"
                :key="field.key || fieldIndex"
                class="fin-detail-drawer__field"
              >
                <dt>{{ field.label }}</dt>
                <dd
                  class="fin-tabular-nums"
                  :class="field.tone && field.tone !== 'default' ? `fin-detail-drawer__value--${field.tone}` : ''"
                >
                  {{ formatValue(field.value) }}
                </dd>
              </div>
            </dl>
          </section>
          <slot />
          <slot name="sections" />
          <div
            v-if="!$slots.default && !$slots.sections && sections.length === 0"
            class="fin-detail-drawer__empty"
            data-testid="detail-drawer-empty"
          >
            {{ emptyText }}
          </div>
        </template>
      </div>

      <footer
        v-if="hasFooter || $slots.footer || $slots.actions"
        class="fin-detail-drawer__footer"
        data-testid="detail-drawer-footer"
      >
        <div class="fin-detail-drawer__footer-extra">
          <slot name="footer" />
        </div>
        <div class="fin-detail-drawer__footer-actions">
          <slot name="actions" :close="close">
            <button
              v-if="showCancel"
              type="button"
              class="fin-detail-drawer__button"
              data-testid="detail-drawer-cancel"
              @click="close"
            >
              {{ cancelText }}
            </button>
            <button
              v-if="showConfirm"
              type="button"
              class="fin-detail-drawer__button fin-detail-drawer__button--primary"
              data-testid="detail-drawer-confirm"
              @click="emit('confirm')"
            >
              {{ confirmText }}
            </button>
          </slot>
        </div>
      </footer>
    </aside>
  </div>
</template>

<style scoped>
.fin-detail-drawer-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  justify-content: flex-end;
  background: rgb(15 20 29 / 38%);
}

.fin-detail-drawer {
  display: flex;
  flex-direction: column;
  height: 100%;
  max-width: 94vw;
  background: var(--fin-surface);
  color: var(--fin-text);
  border-left: 1px solid var(--fin-border);
  box-shadow: var(--fin-shadow-sm);
}

.fin-detail-drawer__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--fin-border);
  background: var(--fin-surface-muted);
}

.fin-detail-drawer__identity {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.fin-detail-drawer__title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.fin-detail-drawer__title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.fin-detail-drawer__subtitle {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.fin-detail-drawer__entity {
  color: var(--fin-primary);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.fin-detail-drawer__status {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 8px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface);
  color: var(--fin-text-secondary);
  font-size: 11px;
  font-weight: 600;
}

.fin-detail-drawer__status--primary {
  border-color: color-mix(in srgb, var(--fin-primary) 35%, transparent);
  background: var(--fin-primary-soft);
  color: var(--fin-primary);
}

.fin-detail-drawer__status--success {
  border-color: color-mix(in srgb, var(--fin-success) 35%, transparent);
  background: color-mix(in srgb, var(--fin-success) 10%, transparent);
  color: var(--fin-success);
}

.fin-detail-drawer__status--warning {
  border-color: color-mix(in srgb, var(--fin-warning) 35%, transparent);
  background: color-mix(in srgb, var(--fin-warning) 10%, transparent);
  color: var(--fin-warning);
}

.fin-detail-drawer__status--danger {
  border-color: color-mix(in srgb, var(--fin-danger) 35%, transparent);
  background: color-mix(in srgb, var(--fin-danger) 10%, transparent);
  color: var(--fin-danger);
}

.fin-detail-drawer__header-extra {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.fin-detail-drawer__close {
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  border: 1px solid transparent;
  border-radius: var(--fin-radius-sm);
  background: transparent;
  color: var(--fin-text-secondary);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.fin-detail-drawer__close:hover {
  border-color: var(--fin-border);
  background: var(--fin-surface);
  color: var(--fin-text);
}

.fin-detail-drawer__body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.fin-detail-drawer__loading,
.fin-detail-drawer__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 120px;
  color: var(--fin-text-disabled);
  font-size: 12px;
}

.fin-detail-drawer__section {
  padding: 10px 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface);
}

.fin-detail-drawer__section-title {
  margin: 0 0 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--fin-border);
  color: var(--fin-text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.fin-detail-drawer__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 8px 14px;
  margin: 0;
}

.fin-detail-drawer__field {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.fin-detail-drawer__field dt {
  color: var(--fin-text-secondary);
  font-size: 12px;
  white-space: nowrap;
}

.fin-detail-drawer__field dd {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-feature-settings: 'tnum';
  word-break: break-all;
}

.fin-detail-drawer__value--up {
  color: var(--fin-up);
}

.fin-detail-drawer__value--down {
  color: var(--fin-down);
}

.fin-detail-drawer__value--warning {
  color: var(--fin-warning);
}

.fin-detail-drawer__value--primary {
  color: var(--fin-primary);
}

.fin-detail-drawer__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  border-top: 1px solid var(--fin-border);
  background: var(--fin-surface-muted);
}

.fin-detail-drawer__footer-extra {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.fin-detail-drawer__footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.fin-detail-drawer__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 30px;
  padding: 0 12px;
  border: 1px solid var(--fin-border-strong);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface);
  color: var(--fin-text);
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
}

.fin-detail-drawer__button:hover {
  border-color: var(--fin-primary);
  color: var(--fin-primary);
}

.fin-detail-drawer__button--primary {
  border-color: var(--fin-primary);
  background: var(--fin-primary);
  color: #fff;
}

.fin-detail-drawer__button--primary:hover {
  color: #fff;
  filter: brightness(1.06);
}
</style>
