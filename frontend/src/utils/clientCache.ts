import type { QueryClient } from '@tanstack/react-query';

const CACHE_PREFIX = 'taphoa_qcache_v1:';

const CACHEABLE_ROOT_KEYS: Record<string, number> = {
  categories: 1000 * 60 * 15, // 15 phút
  skus: 1000 * 60 * 3, // 3 phút
  'dashboard-summary': 1000 * 30, // 30 giây
  alerts: 1000 * 30, // 30 giây
  'report-revenue': 1000 * 60, // 1 phút
  'report-qr': 1000 * 60, // 1 phút
  'report-inventory': 1000 * 60, // 1 phút
};

interface StoredCacheEntry<T = unknown> {
  data: T;
  savedAt: number;
  expiresAt: number;
  queryKey: readonly unknown[];
}

export function getCacheTtlForQueryKey(queryKey: readonly unknown[]): number | null {
  const root = typeof queryKey[0] === 'string' ? queryKey[0] : '';
  return CACHEABLE_ROOT_KEYS[root] ?? null;
}

export function serializeQueryKey(queryKey: readonly unknown[]): string {
  return CACHE_PREFIX + JSON.stringify(queryKey);
}

export function readClientCache<T = unknown>(key: string, now = Date.now()): T | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCacheEntry<T>;
    if (!parsed || typeof parsed.expiresAt !== 'number') return null;
    if (now > parsed.expiresAt) {
      window.localStorage.removeItem(key);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function writeClientCache<T = unknown>(
  queryKey: readonly unknown[],
  data: T,
  ttlMs: number,
  now = Date.now()
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const entry: StoredCacheEntry<T> = {
      data,
      savedAt: now,
      expiresAt: now + ttlMs,
      queryKey,
    };
    window.localStorage.setItem(serializeQueryKey(queryKey), JSON.stringify(entry));
  } catch {
    // Bỏ qua nếu đầy bộ nhớ localStorage
  }
}

export function clearClientCaches(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export function hydrateQueryClientFromStorage(queryClient: QueryClient): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const now = Date.now();
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(CACHE_PREFIX)) continue;
      const raw = window.localStorage.getItem(k);
      if (!raw) continue;
      const entry = JSON.parse(raw) as StoredCacheEntry;
      if (!entry || !Array.isArray(entry.queryKey) || now > entry.expiresAt) {
        window.localStorage.removeItem(k);
        continue;
      }
      if (getCacheTtlForQueryKey(entry.queryKey) !== null) {
        queryClient.setQueryData(entry.queryKey, entry.data, { updatedAt: entry.savedAt });
      }
    }
  } catch {
    // ignore malformed storage entries
  }
}

export function attachQueryCachePersister(queryClient: QueryClient): () => void {
  return queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success') return;
    const key = event.query.queryKey;
    const ttl = getCacheTtlForQueryKey(key);
    if (ttl !== null && event.query.state.data !== undefined) {
      writeClientCache(key, event.query.state.data, ttl);
    }
  });
}
