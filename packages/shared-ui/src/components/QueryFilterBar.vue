<script setup lang="ts">
import { computed, ref, watch } from 'vue';

const props = withDefaults(
  defineProps<{
    title?: string;
    collapsible?: boolean;
    defaultCollapsed?: boolean;
    collapsed?: boolean;
    activeCount?: number;
    loading?: boolean;
    showDefaultActions?: boolean;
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
}>();

const innerCollapsed = ref(props.collapsed ?? props.defaultCollapsed);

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
  border-radius: var(--fin-radius);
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
  border-radius: 999px;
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
  gap: 10px;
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
  filter: brightness(1.06);
}

.fin-filter-bar__button--ghost {
  border-color: transparent;
  background: transparent;
  color: var(--fin-text-secondary);
}
</style>
