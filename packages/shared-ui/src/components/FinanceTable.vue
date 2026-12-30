<script setup lang="ts" generic="T extends Record<string, any>">
import { computed, onMounted, ref, watch } from 'vue';
import {
  getCoreRowModel,
  getSortedRowModel,
  useVueTable,
  type ColumnDef,
  type Header,
  type Row,
  type SortingState,
  type Updater,
  type VisibilityState,
} from '@tanstack/vue-table';
import { useVirtualizer } from '@tanstack/vue-virtual';
import type { TablePreference } from '../api/types';
import type { FinanceTableColumn, FinanceTableSummary } from './FinanceTable.types';

const props = withDefaults(
  defineProps<{
    columns: FinanceTableColumn<any>[];
    data: T[];
    rowKey?: string;
    height?: number;
    rowHeight?: number;
    headerHeight?: number;
    tableId?: string;
    overscan?: number;
    sorting?: SortingState;
    columnVisibility?: VisibilityState;
    summary?: FinanceTableSummary<T>;
    summaryLabel?: string;
    loading?: boolean;
    emptyText?: string;
    stripe?: boolean;
    showColumnSettings?: boolean;
    preferenceLoader?: () =>
      | TablePreference
      | Promise<TablePreference | null | undefined>
      | null
      | undefined;
    preferenceSaver?: (preference: TablePreference) => void | Promise<void>;
  }>(),
  {
    rowKey: 'id',
    height: 480,
    rowHeight: 34,
    headerHeight: 36,
    overscan: 4,
    summaryLabel: '合计',
    emptyText: '暂无数据',
    stripe: true,
    showColumnSettings: true,
  },
);

const emit = defineEmits<{
  (e: 'update:sorting', value: SortingState): void;
  (e: 'update:columnVisibility', value: VisibilityState): void;
  (e: 'preference-change', value: TablePreference): void;
  (e: 'sort-change', value: SortingState): void;
  (e: 'row-click', row: T, index: number): void;
}>();

function computeInitialVisibility(): VisibilityState {
  const state: VisibilityState = {};
  for (const column of props.columns) {
    if (column.visible === false) {
      state[column.key] = false;
    }
  }
  return { ...state, ...(props.columnVisibility ?? {}) };
}

const sorting = ref<SortingState>(props.sorting ? props.sorting.map((item) => ({ ...item })) : []);
const visibility = ref<VisibilityState>(computeInitialVisibility());
const scrollRef = ref<HTMLElement | null>(null);
const settingsOpen = ref(false);

const numericColumnKeys = computed<Set<string>>(() => {
  const keys = new Set<string>();
  for (const column of props.columns) {
    if (column.numeric === true) {
      keys.add(column.key);
      continue;
    }
    if (column.numeric === false) {
      continue;
    }
    if (column.align === 'right') {
      keys.add(column.key);
      continue;
    }
    if (column.align === 'left' || column.align === 'center') {
      continue;
    }
    let sampled = 0;
    let numeric = 0;
    for (let index = 0; index < props.data.length && sampled < 20; index += 1) {
      const raw = (props.data[index] as Record<string, unknown>)[column.key];
      if (raw === null || raw === undefined || raw === '') {
        continue;
      }
      sampled += 1;
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        numeric += 1;
      } else if (
        typeof raw === 'string' &&
        /^-?\d+(?:\.\d+)?%?$/.test(raw.trim()) &&
        Number.isFinite(Number(raw.replace('%', '')))
      ) {
        numeric += 1;
      }
    }
    if (sampled > 0 && numeric === sampled) {
      keys.add(column.key);
    }
  }
  return keys;
});

function isNumericColumn(column: FinanceTableColumn<any> | undefined): boolean {
  return column ? numericColumnKeys.value.has(column.key) : false;
}

function resolvedAlign(column: FinanceTableColumn<any> | undefined): 'left' | 'center' | 'right' {
  if (column?.align) {
    return column.align;
  }
  return isNumericColumn(column) ? 'right' : 'left';
}

function isTabularColumn(column: FinanceTableColumn<any> | undefined): boolean {
  return isNumericColumn(column) || column?.align === 'right';
}

const skeletonRowCount = computed(() =>
  Math.min(12, Math.max(3, Math.ceil((props.height - props.headerHeight) / props.rowHeight))),
);

function skeletonBarWidth(column: FinanceTableColumn<any>, rowIndex: number): string {
  const seed = column.key.length * 7 + rowIndex * 13 + column.title.length * 5;
  return `${50 + (seed % 36)}%`;
}

function toggleSettings(): void {
  settingsOpen.value = !settingsOpen.value;
}

function closeSettings(): void {
  settingsOpen.value = false;
}

function isColumnVisible(column: FinanceTableColumn<any>): boolean {
  return visibility.value[column.key] !== false;
}

function onColumnVisibilityInput(columnKey: string, event: Event): void {
  const target = event.target as HTMLInputElement | null;
  toggleColumn(columnKey, target?.checked ?? !isColumnVisibleByKey(columnKey));
}

function isColumnVisibleByKey(columnKey: string): boolean {
  return visibility.value[columnKey] !== false;
}

function sortFromSettings(columnKey: string, desc: boolean): void {
  const next: SortingState = [{ id: columnKey, desc }];
  applySorting(next);
  emit('sort-change', next);
}

watch(
  () => props.sorting,
  (next) => {
    if (!next) {
      return;
    }
    if (JSON.stringify(next) !== JSON.stringify(sorting.value)) {
      sorting.value = next.map((item) => ({ ...item }));
    }
  },
  { deep: true },
);

watch(
  () => props.columnVisibility,
  (next) => {
    if (!next) {
      return;
    }
    if (JSON.stringify(next) !== JSON.stringify(visibility.value)) {
      visibility.value = { ...next };
    }
  },
  { deep: true },
);

const tableColumns = computed<ColumnDef<T, any>[]>(() =>
  props.columns.map((column, index) => ({
    id: column.key,
    accessorKey: column.key,
    header: column.title,
    enableSorting: column.sortable !== false,
    meta: { finance: column, columnIndex: index },
  })),
);

const table = useVueTable({
  data: computed(() => props.data),
  get columns() {
    return tableColumns.value;
  },
  get state() {
    return {
      sorting: sorting.value,
      columnVisibility: visibility.value,
    };
  },
  getRowId: (row, index) => {
    const key = props.rowKey ? (row as Record<string, unknown>)[props.rowKey] : undefined;
    return key !== undefined && key !== null ? String(key) : String(index);
  },
  onSortingChange: (updater: Updater<SortingState>) => {
    const next = typeof updater === 'function' ? updater(sorting.value) : updater;
    sorting.value = next;
    emit('update:sorting', next);
    notifyPreference();
  },
  onColumnVisibilityChange: (updater: Updater<VisibilityState>) => {
    const next = typeof updater === 'function' ? updater(visibility.value) : updater;
    visibility.value = next;
    emit('update:columnVisibility', next);
    notifyPreference();
  },
  getCoreRowModel: getCoreRowModel(),
  getSortedRowModel: getSortedRowModel(),
});

function getFinanceColumn(columnId: string): FinanceTableColumn<any> | undefined {
  return props.columns.find((column) => column.key === columnId);
}

function columnWidth(column: FinanceTableColumn<any>): number {
  return column.width ?? column.minWidth ?? 140;
}

const visibleColumns = computed(() =>
  props.columns.filter((column) => visibility.value[column.key] !== false),
);

const totalWidth = computed(() =>
  visibleColumns.value.reduce((sum, column) => sum + columnWidth(column), 0),
);

const stickyOffsets = computed<Record<string, { side: 'left' | 'right'; offset: number }>>(() => {
  const map: Record<string, { side: 'left' | 'right'; offset: number }> = {};
  let left = 0;
  for (const column of visibleColumns.value) {
    if (column.fixed === 'left') {
      map[column.key] = { side: 'left', offset: left };
      left += columnWidth(column);
    }
  }
  let right = 0;
  for (let index = visibleColumns.value.length - 1; index >= 0; index -= 1) {
    const column = visibleColumns.value[index];
    if (column.fixed === 'right') {
      map[column.key] = { side: 'right', offset: right };
      right += columnWidth(column);
    }
  }
  return map;
});

function baseCellStyle(
  column: FinanceTableColumn<any> | undefined,
): Record<string, string | number> {
  if (!column) {
    return {};
  }
  const width = columnWidth(column);
  const align = resolvedAlign(column);
  return {
    width: `${width}px`,
    minWidth: `${width}px`,
    maxWidth: `${width}px`,
    flex: `0 0 ${width}px`,
    justifyContent:
      align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start',
    textAlign: align,
  };
}

function bodyCellStyle(
  column: FinanceTableColumn<any> | undefined,
): Record<string, string | number> {
  const style = baseCellStyle(column);
  if (!column) {
    return style;
  }
  const sticky = stickyOffsets.value[column.key];
  if (sticky) {
    style.position = 'sticky';
    style[sticky.side] = `${sticky.offset}px`;
    style.zIndex = 2;
    style.background = 'var(--fin-table-sticky-bg)';
  }
  return style;
}

function headerCellStyle(
  column: FinanceTableColumn<any> | undefined,
): Record<string, string | number> {
  const style = bodyCellStyle(column);
  style.position = 'sticky';
  style.top = '0px';
  style.background = 'var(--fin-table-header-bg)';
  style.zIndex = column && stickyOffsets.value[column.key] ? 5 : 3;
  return style;
}

function footerCellStyle(
  column: FinanceTableColumn<any> | undefined,
): Record<string, string | number> {
  const style = bodyCellStyle(column);
  style.position = 'sticky';
  style.bottom = '0px';
  style.background = 'var(--fin-surface-muted)';
  style.zIndex = column && stickyOffsets.value[column.key] ? 5 : 4;
  return style;
}

const headerGroup = computed<Header<T, unknown>[]>(() => {
  void visibility.value;
  const groups = table.getHeaderGroups();
  return (groups[0]?.headers ?? []) as Header<T, unknown>[];
});

const rows = computed<Row<T>[]>(() => {
  void sorting.value;
  void visibility.value;
  void props.data;
  return table.getSortedRowModel().rows as Row<T>[];
});

const virtualizerOptions = computed(() => ({
  count: rows.value.length,
  getScrollElement: () => scrollRef.value,
  estimateSize: () => props.rowHeight,
  overscan: props.overscan,
  initialRect: { width: 1200, height: props.height },
  observeElementRect: (
    _instance: unknown,
    callback: (rect: { width: number; height: number }) => void,
  ) => {
    callback({ width: 1200, height: props.height });
    return () => undefined;
  },
}));

const rowVirtualizer = useVirtualizer(virtualizerOptions);
const virtualRows = computed(() => rowVirtualizer.value.getVirtualItems());
const totalSize = computed(() => rowVirtualizer.value.getTotalSize());

const paddingTop = computed(() => {
  const items = virtualRows.value;
  return items.length > 0 ? items[0].start : 0;
});

const paddingBottom = computed(() => {
  const items = virtualRows.value;
  if (items.length === 0) {
    return 0;
  }
  const last = items[items.length - 1];
  return Math.max(0, totalSize.value - last.end);
});

function headerTitle(header: Header<T, unknown>): string {
  const column = getFinanceColumn(header.column.id);
  if (column) {
    return column.title;
  }
  const raw = header.column.columnDef.header;
  return typeof raw === 'string' ? raw : header.column.id;
}

function sortState(columnId: string): 'asc' | 'desc' | null {
  const entry = sorting.value.find((item) => item.id === columnId);
  if (!entry) {
    return null;
  }
  return entry.desc ? 'desc' : 'asc';
}

function sortIndicator(column: Header<T, unknown>): string {
  const state = sortState(column.column.id);
  if (state === 'asc') {
    return '▲';
  }
  if (state === 'desc') {
    return '▼';
  }
  return '↕';
}

function isColumnSortable(column: FinanceTableColumn<any> | undefined): boolean {
  return column ? column.sortable !== false : false;
}

function onHeaderClick(header: Header<T, unknown>): void {
  const column = getFinanceColumn(header.column.id);
  if (!column || !isColumnSortable(column)) {
    return;
  }
  const current = sorting.value.find((item) => item.id === column.key);
  let next: SortingState;
  if (!current) {
    next = [{ id: column.key, desc: false }];
  } else if (!current.desc) {
    next = [{ id: column.key, desc: true }];
  } else {
    next = [];
  }
  applySorting(next);
  emit('sort-change', next);
}

function applySorting(next: SortingState): void {
  sorting.value = next;
  emit('update:sorting', next);
  notifyPreference();
}

function formatCellValue(row: Row<T>, cell: ReturnType<Row<T>['getVisibleCells']>[number]): string {
  const column = getFinanceColumn(cell.column.id);
  const value = cell.getValue();
  if (column?.formatter) {
    return column.formatter(value, row.original, row.index);
  }
  if (value === null || value === undefined || value === '') {
    return '-';
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return '-';
    }
    return new Intl.NumberFormat('en-US', {
      useGrouping: false,
      maximumFractionDigits: 20,
    }).format(value);
  }
  return String(value);
}

const resolvedSummary = computed<Record<string, unknown> | null>(() => {
  if (!props.summary) {
    return null;
  }
  const base =
    typeof props.summary === 'function' ? props.summary(props.data) : { ...props.summary };
  const merged: Record<string, unknown> = { ...base };
  for (const column of props.columns) {
    if (!column.summary) {
      continue;
    }
    if (column.summary === 'sum') {
      merged[column.key] = props.data.reduce((sum, row) => {
        const raw = (row as Record<string, unknown>)[column.key];
        const numeric = typeof raw === 'number' ? raw : Number(raw);
        return Number.isFinite(numeric) ? sum + numeric : sum;
      }, 0);
    } else if (column.summary === 'count') {
      merged[column.key] = props.data.length;
    } else {
      merged[column.key] = column.summary(props.data);
    }
  }
  return merged;
});

const showSummary = computed(() => resolvedSummary.value !== null);

interface FooterCell {
  key: string;
  column: FinanceTableColumn<any>;
  text: string;
}

const footerCells = computed<FooterCell[]>(() => {
  const summary = resolvedSummary.value;
  if (!summary) {
    return [];
  }
  return visibleColumns.value.map((column, index) => {
    let text = '';
    if (Object.prototype.hasOwnProperty.call(summary, column.key)) {
      const raw = summary[column.key];
      if (raw === null || raw === undefined || raw === '') {
        text = '-';
      } else if (column.formatter) {
        text = column.formatter(raw, {} as T, -1);
      } else if (typeof raw === 'number' && Number.isFinite(raw)) {
        text = new Intl.NumberFormat('en-US', { maximumFractionDigits: 20 }).format(raw);
      } else {
        text = String(raw);
      }
    } else if (index === 0) {
      text = props.summaryLabel;
    }
    return { key: column.key, column, text };
  });
});

function currentPreference(): TablePreference {
  return {
    sorting: sorting.value.map((item) => ({ ...item })),
    columnVisibility: { ...visibility.value },
  };
}

function notifyPreference(): void {
  const preference = currentPreference();
  emit('preference-change', preference);
  if (props.preferenceSaver) {
    try {
      void Promise.resolve(props.preferenceSaver(preference)).catch(() => undefined);
    } catch {
      // saver must not break table interaction
    }
  }
}

function applyPreference(preference: TablePreference, notify = true): void {
  if (preference.sorting) {
    sorting.value = preference.sorting.map((item) => ({ ...item }));
    emit('update:sorting', sorting.value);
  }
  if (preference.columnVisibility) {
    visibility.value = { ...preference.columnVisibility };
    emit('update:columnVisibility', visibility.value);
  }
  if (notify) {
    notifyPreference();
  }
}

onMounted(async () => {
  if (!props.preferenceLoader) {
    return;
  }
  try {
    const loaded = await props.preferenceLoader();
    if (loaded) {
      applyPreference(loaded, false);
    }
  } catch {
    // ignore preference load failures; keep defaults
  }
});

function scrollToRow(index: number): void {
  const element = scrollRef.value;
  if (!element) {
    return;
  }
  const clamped = Math.max(0, Math.min(index, rows.value.length - 1));
  element.scrollTop = clamped * props.rowHeight;
  rowVirtualizer.value.scrollToOffset(clamped * props.rowHeight);
}

function setSorting(next: SortingState): void {
  applySorting(next);
}

function setColumnVisibility(next: VisibilityState): void {
  visibility.value = { ...next };
  emit('update:columnVisibility', visibility.value);
  notifyPreference();
}

function toggleColumn(columnKey: string, visibleState?: boolean): void {
  const next = { ...visibility.value };
  const target = visibleState ?? next[columnKey] === false;
  next[columnKey] = target;
  setColumnVisibility(next);
}

defineExpose({
  table,
  scrollToRow,
  setSorting,
  setColumnVisibility,
  toggleColumn,
  applyPreference,
  getPreference: currentPreference,
  getSorting: () => sorting.value,
  getVisibility: () => visibility.value,
});
</script>

<template>
  <div class="fin-table" :data-table-id="tableId" :data-row-count="rows.length">
    <div
      v-if="$slots.toolbar"
      class="fin-table__toolbar fin-toolbar"
      data-testid="fin-table-toolbar"
    >
      <slot name="toolbar" :rows="rows" :table="table" :preference="currentPreference()" />
    </div>
    <div v-if="showColumnSettings" class="fin-table__config-bar">
      <button
        type="button"
        class="fin-table__config-button"
        data-testid="column-settings-toggle"
        :aria-expanded="settingsOpen ? 'true' : 'false'"
        @click="toggleSettings"
      >
        列显隐与排序
      </button>
      <div
        v-if="settingsOpen"
        class="fin-table__settings"
        data-testid="column-settings-panel"
        @click.stop
      >
        <div class="fin-table__settings-head">
          <span>列显隐与排序</span>
          <button
            type="button"
            class="fin-table__settings-close"
            aria-label="关闭列设置"
            @click="closeSettings"
          >
            ×
          </button>
        </div>
        <div class="fin-table__settings-body">
          <div
            v-for="column in columns"
            :key="column.key"
            class="fin-table__settings-row"
            :data-settings-column="column.key"
          >
            <label class="fin-table__settings-check">
              <input
                type="checkbox"
                :checked="isColumnVisible(column)"
                :data-testid="`column-visible-${column.key}`"
                @change="onColumnVisibilityInput(column.key, $event)"
              />
              <span>{{ column.title }}</span>
            </label>
            <div v-if="column.sortable !== false" class="fin-table__settings-sort">
              <button
                type="button"
                :class="{ 'is-active': sortState(column.key) === 'asc' }"
                :data-testid="`column-sort-asc-${column.key}`"
                @click="sortFromSettings(column.key, false)"
              >
                升序
              </button>
              <button
                type="button"
                :class="{ 'is-active': sortState(column.key) === 'desc' }"
                :data-testid="`column-sort-desc-${column.key}`"
                @click="sortFromSettings(column.key, true)"
              >
                降序
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div
      ref="scrollRef"
      class="fin-table__scroll"
      role="table"
      :aria-rowcount="rows.length"
      :style="{ height: `${height}px` }"
    >
      <div class="fin-table__canvas" :style="{ width: `${Math.max(totalWidth, 1)}px` }">
        <div
          class="fin-table__header"
          role="row"
          :style="{ width: `${Math.max(totalWidth, 1)}px`, height: `${headerHeight}px` }"
        >
          <div
            v-for="header in headerGroup"
            :key="header.id"
            class="fin-table__cell fin-table__cell--header"
            :class="{
              'fin-table__cell--sortable': isColumnSortable(getFinanceColumn(header.id)),
              'fin-table__cell--sticky': Boolean(
                getFinanceColumn(header.id) && stickyOffsets[header.id],
              ),
              'fin-table__cell--numeric': isNumericColumn(getFinanceColumn(header.id)),
              'fin-tabular-nums': isTabularColumn(getFinanceColumn(header.id)),
            }"
            role="columnheader"
            :data-column-key="header.id"
            :style="headerCellStyle(getFinanceColumn(header.id))"
            @click="onHeaderClick(header)"
          >
            <slot
              :name="`header-${header.id}`"
              :header="header"
              :column="getFinanceColumn(header.id)"
            >
              <span class="fin-table__title">{{ headerTitle(header) }}</span>
            </slot>
            <span
              v-if="isColumnSortable(getFinanceColumn(header.id))"
              class="fin-table__sort"
              aria-hidden="true"
            >
              {{ sortIndicator(header) }}
            </span>
          </div>
        </div>

        <div class="fin-table__body" role="rowgroup" :style="{ width: `${Math.max(totalWidth, 1)}px` }">
          <div
            v-if="loading"
            class="fin-table__skeleton"
            data-testid="fin-table-skeleton"
            :style="{ minHeight: `${Math.max(height - headerHeight, 0)}px` }"
          >
            <div
              v-for="rowIndex in skeletonRowCount"
              :key="rowIndex"
              class="fin-table__skeleton-row"
              :style="{ height: `${rowHeight}px` }"
            >
              <div
                v-for="column in visibleColumns"
                :key="column.key"
                class="fin-table__skeleton-cell"
                :style="{
                  width: `${columnWidth(column)}px`,
                  minWidth: `${columnWidth(column)}px`,
                  flex: `0 0 ${columnWidth(column)}px`,
                }"
              >
                <span
                  class="fin-table__skeleton-bar"
                  :style="{ width: skeletonBarWidth(column, rowIndex) }"
                />
              </div>
            </div>
          </div>
          <div
            v-else-if="rows.length === 0"
            class="fin-table__empty"
            data-testid="fin-table-empty"
            :style="{ height: `${Math.max(height - headerHeight, 0)}px` }"
          >
            <span class="fin-table__empty-icon" aria-hidden="true">◔</span>
            <span>{{ emptyText }}</span>
          </div>
          <template v-else>
            <div :style="{ height: `${paddingTop}px` }" aria-hidden="true" />
            <div
              v-for="virtualRow in virtualRows"
              :key="rows[virtualRow.index].id"
              class="fin-table__row"
              :class="{ 'fin-table__row--stripe': stripe && virtualRow.index % 2 === 1 }"
              role="row"
              :data-row-index="virtualRow.index"
              :style="{
                height: `${rowHeight}px`,
                width: `${Math.max(totalWidth, 1)}px`,
              }"
              @click="emit('row-click', rows[virtualRow.index].original, virtualRow.index)"
            >
              <div
                v-for="cell in rows[virtualRow.index].getVisibleCells()"
                :key="cell.id"
                class="fin-table__cell"
                :class="{
                  'fin-table__cell--sticky': Boolean(stickyOffsets[cell.column.id]),
                  'fin-table__cell--numeric': isNumericColumn(getFinanceColumn(cell.column.id)),
                  'fin-tabular-nums': isTabularColumn(getFinanceColumn(cell.column.id)),
                }"
                role="cell"
                :data-column-key="cell.column.id"
                :style="bodyCellStyle(getFinanceColumn(cell.column.id))"
              >
                <slot
                  :name="`cell-${cell.column.id}`"
                  :row="rows[virtualRow.index].original"
                  :value="cell.getValue()"
                  :index="virtualRow.index"
                  :cell="cell"
                >
                  <span class="fin-table__text">
                    {{ formatCellValue(rows[virtualRow.index], cell) }}
                  </span>
                </slot>
              </div>
            </div>
            <div
              v-if="rows.length > 0"
              :style="{ height: `${paddingBottom}px` }"
              aria-hidden="true"
            />
          </template>
        </div>

        <div
          v-if="showSummary"
          class="fin-table__footer-wrap"
          role="rowgroup"
          :style="{ width: `${Math.max(totalWidth, 1)}px` }"
        >
          <div
            class="fin-table__footer"
            role="row"
            :style="{ width: `${Math.max(totalWidth, 1)}px`, height: `${rowHeight}px` }"
          >
            <div
              v-for="cell in footerCells"
              :key="cell.key"
              class="fin-table__cell fin-table__cell--footer"
              :class="{
                'fin-table__cell--sticky': Boolean(stickyOffsets[cell.key]),
                'fin-table__cell--numeric': isNumericColumn(cell.column),
                'fin-tabular-nums': isTabularColumn(cell.column),
              }"
              role="cell"
              :data-column-key="cell.key"
              :style="footerCellStyle(cell.column)"
            >
              <span class="fin-table__text">{{ cell.text }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.fin-table {
  display: flex;
  flex-direction: column;
  width: 100%;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
  color: var(--fin-text);
  overflow: visible;
  font-variant-numeric: tabular-nums;
}

.fin-table__scroll {
  position: relative;
  overflow: auto;
  width: 100%;
  border-radius: 0 0 var(--fin-radius) var(--fin-radius);
}

.fin-table__config-bar {
  position: relative;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  min-height: 26px;
  padding: 3px 8px;
  background: var(--fin-surface-muted);
  border-bottom: 1px solid var(--fin-border);
}

.fin-table__config-button {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 8px;
  border: 1px solid var(--fin-border-strong);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface);
  color: var(--fin-text-secondary);
  font-size: 11px;
  cursor: pointer;
}

.fin-table__config-button:hover {
  border-color: var(--fin-primary);
  color: var(--fin-primary);
}

.fin-table__settings {
  position: absolute;
  top: 100%;
  right: 8px;
  z-index: 30;
  width: 260px;
  max-height: 300px;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
  box-shadow: var(--fin-shadow-md);
}

.fin-table__settings-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border-bottom: 1px solid var(--fin-border);
  font-size: 12px;
  font-weight: 600;
}

.fin-table__settings-close {
  border: 0;
  background: transparent;
  color: var(--fin-text-secondary);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}

.fin-table__settings-body {
  overflow: auto;
  padding: 4px 0;
}

.fin-table__settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 10px;
  font-size: 12px;
}

.fin-table__settings-row:hover {
  background: var(--fin-table-row-hover);
}

.fin-table__settings-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  cursor: pointer;
}

.fin-table__settings-check span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fin-table__settings-sort {
  display: inline-flex;
  gap: 2px;
  flex-shrink: 0;
}

.fin-table__settings-sort button {
  height: 20px;
  padding: 0 5px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface);
  color: var(--fin-text-secondary);
  font-size: 11px;
  cursor: pointer;
}

.fin-table__settings-sort button.is-active {
  border-color: var(--fin-primary);
  color: var(--fin-primary);
  background: var(--fin-primary-soft);
}

.fin-table__canvas {
  position: relative;
}

.fin-table__header,
.fin-table__row,
.fin-table__footer {
  display: flex;
  align-items: stretch;
}

.fin-table__cell {
  display: flex;
  align-items: center;
  box-sizing: border-box;
  padding: 0 10px;
  border-bottom: 1px solid var(--fin-border);
  border-right: 1px solid var(--fin-border);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: var(--fin-font-size);
  line-height: var(--fin-line-height);
}

.fin-table__cell--header {
  font-weight: 600;
  color: var(--fin-text-secondary);
  user-select: none;
}

.fin-table__cell--sortable {
  cursor: pointer;
}

.fin-table__sort {
  margin-left: 4px;
  font-size: 10px;
  opacity: 0.75;
}

.fin-table__title,
.fin-table__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fin-table__row {
  background: var(--fin-surface);
}

.fin-table__row--stripe {
  background: var(--fin-table-row-stripe);
}

.fin-table__row:hover {
  background: var(--fin-table-row-hover);
}

.fin-table__row:hover .fin-table__cell--sticky {
  background: var(--fin-table-row-hover);
}

.fin-table__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: var(--fin-text-disabled);
  font-size: 12px;
}

.fin-table__empty-icon {
  font-size: 22px;
  line-height: 1;
  opacity: 0.6;
}

.fin-table__cell--numeric {
  font-variant-numeric: tabular-nums;
  font-feature-settings: 'tnum';
}

.fin-table__skeleton {
  display: flex;
  flex-direction: column;
}

.fin-table__skeleton-row {
  display: flex;
  align-items: stretch;
}

.fin-table__skeleton-cell {
  display: flex;
  align-items: center;
  box-sizing: border-box;
  padding: 0 10px;
  border-bottom: 1px solid var(--fin-border);
  border-right: 1px solid var(--fin-border);
}

.fin-table__skeleton-bar {
  display: block;
  height: 10px;
  border-radius: 3px;
  background: linear-gradient(
    90deg,
    var(--fin-surface-muted) 25%,
    var(--fin-border) 50%,
    var(--fin-surface-muted) 75%
  );
  background-size: 200% 100%;
  animation: fin-table-shimmer 1.4s ease infinite;
}

@keyframes fin-table-shimmer {
  0% {
    background-position: 200% 0;
  }

  100% {
    background-position: -200% 0;
  }
}

.fin-table__footer-wrap {
  border-top: 1px solid var(--fin-border-strong);
  background: var(--fin-surface-muted);
}

.fin-table__cell--footer {
  font-weight: 600;
  border-bottom: none;
}

.fin-table__toolbar {
  border-bottom: 1px solid var(--fin-border);
}
</style>
