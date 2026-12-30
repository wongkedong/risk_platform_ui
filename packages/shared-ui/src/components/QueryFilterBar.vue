<script setup lang="ts">
import { computed, ref, watch } from 'vue';

export interface DatePresetPayload {
  key: string;
  label: string;
  startDate: string;
  endDate: string;
}

const DATE_PRESETS: Array<{ key: string; label: string }> = [
  { key: 'today', label: '当日' },
  { key: 'last7', label: '近7日' },
  { key: 'last30', label: '近30日' },
  { key: 'ytd', label: '年初至今' },
];

const props = withDefaults(
  defineProps<{
    title?: string;
    collapsible?: boolean;
    defaultCollapsed?: boolean;
    collapsed?: boolean;
    activeCount?: number;
    loading?: boolean;
    showDefaultActions?: boolean;
    showDatePresets?: boolean;
    datePreset?: string;
    searchText?: string;
    resetText?: string;
    expandText?: string;
    collapseText?: string;
  }>(),
  {
    title: '筛选条件',
    collapsible: true,
    defaultCollapsed: false,
    activeCount: 0,
    loading: false,
    showDefaultActions: true,
    showDatePresets: true,
    searchText: '查询',
    resetText: '重置',
    expandText: '展开筛选',
    collapseText: '收起筛选',
  },
);

const emit = defineEmits<{
  (e: 'search'): void;
  (e: 'reset'): void;
  (e: 'update:collapsed', value: boolean): void;
  (e: 'toggle', value: boolean): void;
  (e: 'update:datePreset', value: string): void;
  (e: 'preset-change', value: DatePresetPayload): void;
}>();

const innerCollapsed = ref(props.collapsed ?? props.defaultCollapsed);
const activePreset = ref(props.datePreset ?? '');

watch(
  () => props.datePreset,
  (next) => {
    if (next !== undefined) {
      activePreset.value = next;
    }
  },
);

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildPreset(key: string, label: string): DatePresetPayload {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  if (key === 'last7') {
    start.setDate(start.getDate() - 6);
  } else if (key === 'last30') {
    start.setDate(start.getDate() - 29);
  } else if (key === 'ytd') {
    start.setMonth(0, 1);
  }
  return {
    key,
    label,
    startDate: formatDate(start),
    endDate: formatDate(end),
  };
}

function applyDatePreset(preset: { key: string; label: string }): void {
  activePreset.value = preset.key;
  emit('update:datePreset', preset.key);
  emit('preset-change', buildPreset(preset.key, preset.label));
}

watch(
  () => props.collapsed,
  (next) => {
    if (next !== undefined) {
      innerCollapsed.value = next;
    }
  },
);

const isCollapsed = computed(() => props.collapsible && innerCollapsed.value);

function setCollapsed(value: boolean): void {
  innerCollapsed.value = value;
  emit('update:collapsed', value);
  emit('toggle', value);
}

function toggle(): void {
  if (!props.collapsible) {
    return;
  }
  setCollapsed(!innerCollapsed.value);
}

function onSearch(): void {
  emit('search');
}

function onReset(): void {
  emit('reset');
}
</script>

<template>
  <section
    class="fin-filter-bar"
    data-testid="query-filter-bar"
    :data-collapsed="isCollapsed ? 'true' : 'false'"
  >
    <header class="fin-filter-bar__header">
      <div class="fin-filter-bar__heading">
        <span class="fin-filter-bar__title">{{ title }}</span>
        <span
          v-if="activeCount > 0"
          class="fin-filter-bar__badge"
          data-testid="query-filter-active-count"
        >
          已选 {{ activeCount }} 项
        </span>
      </div>
      <div class="fin-filter-bar__header-actions">
        <slot name="toolbar" />
        <button
          v-if="collapsible"
          type="button"
          class="fin-filter-bar__button fin-filter-bar__button--ghost"
          data-testid="query-filter-toggle"
          @click="toggle"
        >
          {{ isCollapsed ? expandText : collapseText }}
        </button>
      </div>
    </header>

    <div
      v-show="!isCollapsed"
      class="fin-filter-bar__body"
      data-testid="query-filter-body"
    >
      <div
        v-if="showDatePresets"
        class="fin-filter-bar__presets"
        data-testid="query-filter-date-presets"
      >
        <span class="fin-filter-bar__presets-label">快捷日期</span>
        <button
          v-for="preset in DATE_PRESETS"
          :key="preset.key"
          type="button"
          class="fin-filter-bar__preset"
          :class="{ 'fin-filter-bar__preset--active': activePreset === preset.key }"
          :data-testid="`date-preset-${preset.key}`"
          @click="applyDatePreset(preset)"
        >
          {{ preset.label }}
        </button>
      </div>
      <div class="fin-filter-bar__fields">
        <slot />
      </div>
      <div
        v-if="showDefaultActions || $slots.actions"
        class="fin-filter-bar__actions"
      >
        <slot name="actions" />
        <template v-if="showDefaultActions">
          <button
            type="button"
            class="fin-filter-bar__button"
            data-testid="query-filter-reset"
            :disabled="loading"
            @click="onReset"
          >
            {{ resetText }}
          </button>
          <button
            type="button"
            class="fin-filter-bar__button fin-filter-bar__button--primary"
            data-testid="query-filter-search"
            :disabled="loading"
            @click="onSearch"
          >
            {{ loading ? '查询中…' : searchText }}
          </button>
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped>
.fin-filter-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface);
}

.fin-filter-bar__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.fin-filter-bar__heading {
  display: flex;
  align-items: center;
  gap: 8px;
}

.fin-filter-bar__title {
  font-size: 12px;
  font-weight: 600;
  color: var(--fin-text-secondary);
}

.fin-filter-bar__badge {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: var(--fin-radius-sm);
  background: var(--fin-primary-soft);
  color: var(--fin-primary);
  font-size: 11px;
}

.fin-filter-bar__header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.fin-filter-bar__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.fin-filter-bar__fields {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px 12px;
  min-width: 0;
}

.fin-filter-bar__fields :deep(label),
.fin-filter-bar__fields :deep(.fin-filter-field) {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  flex: 0 0 auto;
  min-width: 0;
}

.fin-filter-bar__fields :deep(label) > span,
.fin-filter-bar__fields :deep(.fin-filter-field) > span {
  color: var(--fin-text-secondary);
  font-size: 12px;
  line-height: 16px;
  text-align: left;
  white-space: nowrap;
}

.fin-filter-bar__fields :deep(.portal-input),
.fin-filter-bar__fields :deep(input[type='date']),
.fin-filter-bar__fields :deep(select) {
  box-sizing: border-box;
  height: 30px;
  min-height: 30px;
  width: 180px;
  min-width: 180px;
  max-width: 100%;
}

.fin-filter-bar__fields :deep(.el-input),
.fin-filter-bar__fields :deep(.el-select),
.fin-filter-bar__fields :deep(.el-input-number) {
  width: 180px;
  min-width: 180px;
}

.fin-filter-bar__fields :deep(.el-date-editor),
.fin-filter-bar__fields :deep(.el-date-editor--daterange),
.fin-filter-bar__fields :deep(.el-date-editor--datetimerange) {
  width: 240px;
  min-width: 240px;
}

.fin-filter-bar__fields :deep(.el-input__wrapper),
.fin-filter-bar__fields :deep(.el-select__wrapper),
.fin-filter-bar__fields :deep(.el-date-editor .el-input__wrapper) {
  box-sizing: border-box;
  height: 30px;
  min-height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--fin-radius-sm);
  background-color: var(--fin-surface);
  box-shadow: 0 0 0 1px var(--fin-border-strong) inset;
  color: var(--fin-text);
}

.fin-filter-bar__fields :deep(.el-input__wrapper.is-focus),
.fin-filter-bar__fields :deep(.el-select__wrapper.is-focused),
.fin-filter-bar__fields :deep(.el-select__wrapper.is-focus) {
  box-shadow: 0 0 0 1px var(--fin-primary) inset;
}

.fin-filter-bar__fields :deep(.el-input__inner) {
  height: 28px;
  line-height: 28px;
  color: var(--fin-text);
}

.fin-filter-bar__fields :deep(.el-input__inner::placeholder),
.fin-filter-bar__fields :deep(.el-select__placeholder) {
  color: var(--fin-text-disabled);
}

.fin-filter-bar__presets {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.fin-filter-bar__presets-label {
  margin-right: 2px;
  color: var(--fin-text-secondary);
  font-size: 11px;
  white-space: nowrap;
}

.fin-filter-bar__preset {
  height: 26px;
  padding: 0 8px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface-muted);
  color: var(--fin-text-secondary);
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
}

.fin-filter-bar__preset:hover {
  border-color: var(--fin-primary);
  color: var(--fin-primary);
}

.fin-filter-bar__preset--active {
  border-color: var(--fin-primary);
  background: var(--fin-primary-soft);
  color: var(--fin-primary);
  font-weight: 600;
}

.fin-filter-bar__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
}

.fin-filter-bar__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 30px;
  padding: 0 12px;
  border: 1px solid var(--fin-border-strong);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface);
  color: var(--fin-text);
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}

.fin-filter-bar__button:hover:not(:disabled) {
  border-color: var(--fin-primary);
  color: var(--fin-primary);
}

.fin-filter-bar__button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.fin-filter-bar__button--primary {
  border-color: var(--fin-primary);
  background: var(--fin-primary);
  color: #fff;
}

.fin-filter-bar__button--primary:hover:not(:disabled) {
  color: #fff;
  filter: brightness(1.04);
}

.fin-filter-bar__button--ghost {
  border-color: transparent;
  background: transparent;
  color: var(--fin-text-secondary);
}
</style>
