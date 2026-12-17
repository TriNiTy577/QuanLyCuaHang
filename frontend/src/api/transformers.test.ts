import { describe, it, expect } from 'vitest';
import {
  transformBackendUser,
  transformBackendSku,
  transformBackendOrder,
  transformBackendShift,
} from './transformers';

describe('API transformers (snake_case -> camelCase)', () => {
  it('transforms BackendUser correctly', () => {
    const u = transformBackendUser({
      user_id: 1,
      username: 'owner',
      full_name: 'Nguyễn Văn Chủ',
      roles: ['OWNER'],
      status: 'ACTIVE',
      created_at: '2026-12-07T08:00:00.000+07:00',
    });
    expect(u.id).toBe(1);
    expect(u.fullName).toBe('Nguyễn Văn Chủ');
    expect(u.roles).toEqual(['OWNER']);
  });

  it('transforms BackendSku correctly', () => {
    const s = transformBackendSku({
      sku_id: 5,
      category_id: 3,
      category_name: 'Sữa',
      barcode: '8934673100015',
      internal_code: 'NB00000005',
      sku_name: 'Sữa tươi 1L',
      unit: 'hộp',
      price: 32000,
      has_expiry: true,
      min_stock: 10,
      status: 'ACTIVE',
      available_qty: 25,
      created_at: '2026-12-07T08:00:00.000+07:00',
    });
    expect(s.id).toBe(5);
    expect(s.name).toBe('Sữa tươi 1L');
    expect(s.currentStock).toBe(25);
    expect(s.hasExpiry).toBe(true);
  });

  it('transforms BackendOrder and items correctly', () => {
    const o = transformBackendOrder({
      order_id: 12,
      ref_code: 'HD26120700012',
      shift_id: 2,
      status: 'PAID',
      total_amount: 64000,
      created_at: '2026-12-07T09:00:00.000+07:00',
      paid_at: '2026-12-07T09:01:00.000+07:00',
      items: [
        {
          order_item_id: 1,
          sku_id: 5,
          sku_name: 'Sữa tươi 1L',
          barcode: '8934673100015',
          internal_code: 'NB00000005',
          unit: 'hộp',
          quantity: 2,
          unit_price: 32000,
          line_total: 64000,
          available_qty: 23,
        },
      ],
      payment: null,
    });
    expect(o.id).toBe(12);
    expect(o.refCode).toBe('HD26120700012');
    expect(o.total).toBe(64000);
    expect(o.items).toHaveLength(1);
    expect(o.items[0].lineTotal).toBe(64000);
  });

  it('transforms BackendShift correctly', () => {
    const sh = transformBackendShift({
      shift_id: 3,
      cashier_id: 2,
      cashier_name: 'Trần Thu Ngân',
      cashier_username: 'cashier',
      opened_at: '2026-12-07T08:00:00.000+07:00',
      opening_cash: 1000000,
      closed_at: null,
      cash_sales: 2500000,
      qr_sales: 800000,
      paid_orders_count: 10,
      expected_cash_so_far: 3500000,
      expected_cash: null,
      counted_cash: null,
      variance: null,
      variance_threshold: 50000,
      status: 'OPEN',
      approved_by: null,
      approved_by_name: null,
      approved_at: null,
    });
    expect(sh.id).toBe(3);
    expect(sh.expectedCash).toBe(3500000);
    expect(sh.qrSales).toBe(800000);
  });
});
