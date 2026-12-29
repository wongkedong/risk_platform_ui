import { ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue';
import { httpClient, type HttpClient } from '../api/httpClient';

export type DictSource = 'upms' | 'sys' | 'jxu';

export interface DictItem {
  code: string;
  label: string;
  orderNo?: number;
  defaultValue?: boolean | string;
}

export interface UseDictOptions {
  immediate?: boolean;
  ttlMs?: number;
  client?: HttpClient;
}

interface CacheEntry {
  items: DictItem[];
  expiresAt: number;
}

const dictCache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<DictItem[]>>();
const DEFAULT_TTL_MS = 5 * 60 * 1000;

export function clearDictCache(): void {
  dictCache.clear();
  inflight.clear();
}

export function useDict(
  source: MaybeRefOrGetter<DictSource | null | undefined>,
  code: MaybeRefOrGetter<string | null | undefined>,
  options: UseDictOptions = {},
) {
  const items = ref<DictItem[]>([]);
  const loading = ref(false);
  const error = ref<Error | null>(null);
  let requestSeq = 0;

  const client = options.client ?? httpClient;
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;

  async function fetchDict(force = false): Promise<DictItem[]> {
    const currentSource = toValue(source);
    const currentCode = toValue(code);
    if (!currentSource || !currentCode) {
      return [];
    }
    const key = `${currentSource}:${currentCode}`;
    const now = Date.now();
    if (!force) {
      const cached = dictCache.get(key);
      if (cached && cached.expiresAt > now) {
        return cached.items;
      }
    }
    const existing = inflight.get(key);
    if (existing) {
      return existing;
    }
    const pending = client
      .get<DictItem[]>(
        `/api/v1/platform/dicts/${encodeURIComponent(currentSource)}/${encodeURIComponent(currentCode)}`,
      )
      .then((response) => {
        const list = Array.isArray(response) ? response : [];
        dictCache.set(key, { items: list, expiresAt: Date.now() + ttlMs });
        return list;
      })
      .finally(() => {
        inflight.delete(key);
      });
    inflight.set(key, pending);
    return pending;
  }

  async function load(force = false): Promise<void> {
    const seq = ++requestSeq;
    loading.value = true;
    error.value = null;
    try {
      const list = await fetchDict(force);
      if (seq === requestSeq) {
        items.value = [...list].sort((a, b) => (a.orderNo ?? 0) - (b.orderNo ?? 0));
      }
    } catch (err) {
      if (seq === requestSeq) {
        items.value = [];
        error.value = err instanceof Error ? err : new Error(String(err));
      }
    } finally {
      if (seq === requestSeq) {
        loading.value = false;
      }
    }
  }

  async function refresh(): Promise<void> {
    return load(true);
  }

  if (options.immediate !== false) {
    watch(
      () => [toValue(source), toValue(code)] as const,
      ([nextSource, nextCode]) => {
        if (!nextSource || !nextCode) {
          items.value = [];
          loading.value = false;
          return;
        }
        void load();
      },
      { immediate: true },
    );
  }

  return {
    items,
    options: items,
    loading,
    error,
    load,
    refresh,
  };
}

export type UseDictReturn = ReturnType<typeof useDict>;
export type DictOptionsRef = Ref<DictItem[]>;
