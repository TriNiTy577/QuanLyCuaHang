import { describe, it, expect, beforeEach } from 'vitest';
import {
  getCacheTtlForQueryKey,
  serializeQueryKey,
  readClientCache,
  writeClientCache,
  clearClientCaches,
} from './clientCache';

describe('clientCache', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('cho phép cache danh mục/báo cáo và không cache POS/ca làm việc nhạy cảm', () => {
    expect(getCacheTtlForQueryKey(['categories'])).toBeGreaterThan(0);
    expect(getCacheTtlForQueryKey(['skus', { page: 1 }])).toBeGreaterThan(0);
    expect(getCacheTtlForQueryKey(['dashboard-summary'])).toBeGreaterThan(0);
    expect(getCacheTtlForQueryKey(['orders', 1])).toBeNull();
    expect(getCacheTtlForQueryKey(['current-shift'])).toBeNull();
    expect(getCacheTtlForQueryKey(['audit-logs'])).toBeNull();
  });

  it('đọc/ghi cache hợp lệ và tự xóa khi hết TTL', () => {
    const key = ['categories'];
    const now = 1_700_000_000_000;
    writeClientCache(key, { items: [{ id: 1, name: 'Đồ uống' }] }, 5000, now);

    const hit = readClientCache<{ items: Array<{ id: number }> }>(serializeQueryKey(key), now + 2000);
    expect(hit?.items).toHaveLength(1);

    const expired = readClientCache(serializeQueryKey(key), now + 6000);
    expect(expired).toBeNull();
  });

  it('clearClientCaches xóa toàn bộ cache query khi đăng xuất nhưng giữ nguyên key khác', () => {
    window.localStorage.setItem('other-app-key', 'keep');
    writeClientCache(['categories'], { items: [] }, 60000);
    writeClientCache(['skus'], { items: [] }, 60000);

    clearClientCaches();
    expect(readClientCache(serializeQueryKey(['categories']))).toBeNull();
    expect(readClientCache(serializeQueryKey(['skus']))).toBeNull();
    expect(window.localStorage.getItem('other-app-key')).toBe('keep');
  });
});
