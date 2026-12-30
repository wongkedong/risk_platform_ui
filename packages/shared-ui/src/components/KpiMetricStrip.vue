<script setup lang="ts">
import { ref, watch } from 'vue';
import type { KpiMetricItem, KpiTrend } from './FinanceTable.types';

const props = withDefaults(
  defineProps<{
    items: KpiMetricItem[];
    activeKey?: string | null;
    loading?: boolean;
    selectable?: boolean;
  }>(),
  {
    activeKey: null,
    loading: false,
    selectable: true,
  },
);

const emit = defineEmits<{
  (e: 'select', item: KpiMetricItem, index: number): void;
  (e: 'update:activeKey', key: string): void;
}>();

const localActive = ref<string | null>(props.activeKey ?? null);

watch(
  () => props.activeKey,
  (next) => {
    localActive.value = next ?? null;
  },
);

function onSelect(item: KpiMetricItem, index: number): void {
  if (!props.selectable) {
    return;
  }
  const next = localActive.value === item.key ? null : item.key;
  localActive.value = next;
  emit('update:activeKey', next ?? '');
  emit('select', item, index);
}

function hasDelta(item: KpiMetricItem): boolean {
  if (item.deltaText !== undefined && item.deltaText !== '') {
    return true;
  }
  return item.delta !== undefined && item.delta !== null && item.delta !== '';
}

function resolveTrend(item: KpiMetricItem): KpiTrend {
  if (item.trend) {
    return item.trend;
  }
  const source = item.delta ?? item.deltaText ?? '';
  const parsed = Number(String(source).replace(/[,%\s]/g, ''));
  if (Number.isFinite(parsed)) {
    if (parsed > 0) {
      return 'up';
    }
    if (parsed < 0) {
      return 'down';
    }
  }
  return 'flat';
}

function trendArrow(trend: KpiTrend): string {
  if (trend === 'up') {
    return '▲';
  }
  if (trend === 'down') {
    return '▼';
  }
  return '—';
}

function formatDelta(item: KpiMetricItem): string {
  if (item.deltaText !== undefined && item.deltaText !== '') {
    return item.deltaText;
  }
  if (typeof item.delta === 'number') {
    if (!Number.isFinite(item.delta)) {
      return '-';
    }
    const sign = item.delta > 0 ? '+' : '';
    return `${sign}${item.delta}`;
  }
  return String(item.delta ?? '-');
}

function displayValue(item: KpiMetricItem): string {
  if (item.value === null || item.value === undefined || item.value === '') {
    return '-';
  }
  if (typeof item.value === 'number') {
    if (!Number.isFinite(item.value)) {
      return '-';
    }
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(item.value);
  }
  return String(item.value);
}

function toneClass(tone: string | undefined): string {
  if (!tone || tone === 'default') {
    return '';
  }
  return `fin-kpi__value--${tone}`;
}
</script>

<template>
  <section
    class="fin-kpi-strip"
    data-testid="kpi-metric-strip"
    :data-count="items.length"
  >
    <template v-if="loading">
      <div
        v-for="index in 4"
        :key="index"
        class="fin-kpi fin-kpi--skeleton"
        data-testid="kpi-skeleton"
      >
        <span class="fin-kpi__skeleton-line" />
        <span class="fin-kpi__skeleton-value" />
        <span class="fin-kpi__skeleton-line fin-kpi__skeleton-line--short" />
      </div>
    </template>
    <template v-else>
      <button
        v-for="(item, index) in items"
        :key="item.key"
        type="button"
        class="fin-kpi"
        :class="{
          'fin-kpi--active': localActive === item.key,
          'fin-kpi--clickable': selectable,
        }"
        :data-testid="`kpi-${item.key}`"
        :data-active="localActive === item.key ? 'true' : 'false'"
        :disabled="!selectable"
        @click="onSelect(item, index)"
      >
        <span class="fin-kpi__title">{{ item.title }}</span>
        <span class="fin-kpi__main">
          <span class="fin-kpi__value fin-tabular-nums" :class="toneClass(item.tone)">
            {{ displayValue(item) }}
          </span>
          <span v-if="item.unit" class="fin-kpi__unit">{{ item.unit }}</span>
        </span>
        <span class="fin-kpi__meta">
          <span
            v-if="hasDelta(item)"
            class="fin-kpi__delta fin-tabular-nums"
            :class="`fin-kpi__delta--${resolveTrend(item)}`"
            data-testid="kpi-delta"
          >
            <span class="fin-kpi__arrow" aria-hidden="true">{{ trendArrow(resolveTrend(item)) }}</span>
            <span>{{ formatDelta(item) }}</span>
          </span>
          <span v-if="item.compareLabel" class="fin-kpi__compare">{{ item.compareLabel }}</span>
          <span v-if="item.hint" class="fin-kpi__hint">{{ item.hint }}</span>
        </span>
      </button>
    </template>
    <div
      v-if="!loading && items.length === 0"
      class="fin-kpi__empty"
      data-testid="kpi-empty"
    >
      暂无指标
    </div>
  </section>
</template>

<style scoped>
.fin-kpi-strip {
  display: flex;
  align-items: stretch;
  gap: 10px;
  width: 100%;
  overflow-x: auto;
}

.fin-kpi {
  flex: 1 1 0;
  min-width: 170px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
  color: var(--fin-text);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease,
    background-color 0.15s ease;
}

.fin-kpi:disabled {
  cursor: default;
}

.fin-kpi--clickable:hover {
  border-color: var(--fin-primary);
  box-shadow: var(--fin-shadow-sm);
}

.fin-kpi--active {
  border-color: var(--fin-primary);
  background: var(--fin-primary-soft);
}

.fin-kpi__title {
  color: var(--fin-text-secondary);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fin-kpi__main {
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: 4px;
}

.fin-kpi__value {
  font-size: 22px;
  font-weight: 700;
  line-height: 28px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-feature-settings: 'tnum';
  word-break: break-all;
}

.fin-kpi__value--up {
  color: var(--fin-up);
}

.fin-kpi__value--down {
  color: var(--fin-down);
}

.fin-kpi__value--warning {
  color: var(--fin-warning);
}

.fin-kpi__value--primary {
  color: var(--fin-primary);
}

.fin-kpi__unit {
  color: var(--fin-text-secondary);
  font-size: 11px;
}

.fin-kpi__meta {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 16px;
  font-size: 11px;
  color: var(--fin-text-secondary);
}

.fin-kpi__delta {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.fin-kpi__delta--up {
  color: var(--fin-up);
}

.fin-kpi__delta--down {
  color: var(--fin-down);
}

.fin-kpi__delta--flat {
  color: var(--fin-text-secondary);
}

.fin-kpi__arrow {
  font-size: 9px;
  line-height: 1;
}

.fin-kpi__hint {
  color: var(--fin-text-disabled);
}

.fin-kpi__empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 72px;
  border: 1px dashed var(--fin-border);
  border-radius: var(--fin-radius);
  color: var(--fin-text-disabled);
  font-size: 12px;
}

.fin-kpi--skeleton {
  cursor: default;
}

.fin-kpi__skeleton-line,
.fin-kpi__skeleton-value {
  display: block;
  border-radius: 3px;
  background: var(--fin-surface-muted);
}

.fin-kpi__skeleton-line {
  width: 52%;
  height: 10px;
}

.fin-kpi__skeleton-line--short {
  width: 34%;
}

.fin-kpi__skeleton-value {
  width: 76%;
  height: 22px;
  align-self: flex-end;
}
</style>
