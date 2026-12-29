import { ref, type Ref } from 'vue';
import { httpClient, type HttpClient } from '../api/httpClient';
import type { TablePreference } from '../api/types';

export interface TableSortRecord {
  userId?: string;
  tableId?: string;
  columns?: unknown;
  columnsRaw?: string | null;
  configured?: boolean;
}

export interface UseTablePreferenceOptions {
  /** Optional custom client (defaults to the shared singleton httpClient). */
  client?: HttpClient;
  /** If true, loads preference immediately when the composable is created. */
  immediate?: boolean;
}

export interface UseTablePreferenceReturn {
  tableId: string;
  preference: Ref<TablePreference>;
  loading: Ref<boolean>;
  saving: Ref<boolean>;
  ready: Ref<boolean>;
  load: () => Promise<TablePreference | null>;
  save: (preference: TablePreference) => Promise<void>;
  reset: () => Promise<void>;
  preferenceLoader: () => Promise<TablePreference | null>;
  preferenceSaver: (preference: TablePreference) => Promise<void>;
}

function clonePreference(preference: TablePreference): TablePreference {
  return {
    sorting: (preference.sorting ?? []).map((item) => ({ id: item.id, desc: Boolean(item.desc) })),
    columnVisibility: { ...(preference.columnVisibility ?? {}) },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Normalize persisted `sys_table_sort.columns` payloads.
 * Supports both the structured `TablePreference` object and the legacy array of
 * `{ id, desc }` sort descriptors (or plain column key arrays).
 */
export function normalizeTablePreference(raw: unknown): TablePreference | null {
  let value = raw;
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) {
      return null;
    }
    try {
      value = JSON.parse(text) as unknown;
    } catch {
      return null;
    }
  }
  if (value === null || value === undefined) {
    return null;
  }
  if (Array.isArray(value)) {
    return normalizeSortingArray(value);
  }
  if (!isRecord(value)) {
    return null;
  }
  const sortingSource = value.sorting;
  const visibilitySource = value.columnVisibility;
  const sorting = Array.isArray(sortingSource) ? normalizeSortingArray(sortingSource)?.sorting : [];
  const columnVisibility: Record<string, boolean> = {};
  if (isRecord(visibilitySource)) {
    for (const [key, visible] of Object.entries(visibilitySource)) {
      columnVisibility[key] = Boolean(visible);
    }
  }
  if (!sorting && Object.keys(columnVisibility).length === 0) {
    return null;
  }
  return { sorting: sorting ?? [], columnVisibility };
}

function normalizeSortingArray(list: unknown[]): TablePreference | null {
  const sorting: Array<{ id: string; desc: boolean }> = [];
  for (const entry of list) {
    if (typeof entry === 'string' && entry.length > 0) {
      sorting.push({ id: entry, desc: false });
      continue;
    }
    if (isRecord(entry) && typeof entry.id === 'string' && entry.id.length > 0) {
      sorting.push({ id: entry.id, desc: Boolean(entry.desc) });
    }
  }
  if (sorting.length === 0) {
    return null;
  }
  return { sorting, columnVisibility: {} };
}

function preferenceEndpoint(tableId: string): string {
  return `/api/v1/platform/preferences/table-sort/${encodeURIComponent(tableId)}`;
}

/**
 * Persist and restore {@link FinanceTable} column sorting / visibility against
 * `sys_table_sort` via `/api/v1/platform/preferences/table-sort/{tableId}`.
 */
export function useTablePreference(
  tableId: string,
  options: UseTablePreferenceOptions = {},
): UseTablePreferenceReturn {
  const client = options.client ?? httpClient;
  const preference = ref<TablePreference>({ sorting: [], columnVisibility: {} });
  const loading = ref(false);
  const saving = ref(false);
  const ready = ref(false);
  let pendingSave: Promise<void> = Promise.resolve();

  async function load(): Promise<TablePreference | null> {
    loading.value = true;
    try {
      const record = await client.get<TableSortRecord>(preferenceEndpoint(tableId));
      const parsed = normalizeTablePreference(
        record?.configured === false ? null : (record?.columns ?? record?.columnsRaw ?? null),
      );
      if (parsed) {
        preference.value = parsed;
      } else {
        preference.value = { sorting: [], columnVisibility: {} };
      }
      return parsed;
    } catch {
      return null;
    } finally {
      ready.value = true;
      loading.value = false;
    }
  }

  async function persist(next: TablePreference): Promise<void> {
    const snapshot = clonePreference(next);
    preference.value = snapshot;
    saving.value = true;
    try {
      await client.put<TableSortRecord>(preferenceEndpoint(tableId), {
        columns: snapshot,
      });
    } catch {
      // Persisting preferences must never break table interaction.
    } finally {
      saving.value = false;
    }
  }

  function save(next: TablePreference): Promise<void> {
    pendingSave = pendingSave.then(() => persist(next));
    return pendingSave;
  }

  async function reset(): Promise<void> {
    await save({ sorting: [], columnVisibility: {} });
  }

  async function preferenceLoader(): Promise<TablePreference | null> {
    return load();
  }

  async function preferenceSaver(next: TablePreference): Promise<void> {
    await save(next);
  }

  if (options.immediate) {
    void load();
  }

  return {
    tableId,
    preference,
    loading,
    saving,
    ready,
    load,
    save,
    reset,
    preferenceLoader,
    preferenceSaver,
  };
}
