/**
 * Transformers - Convert between backend (snake_case) and frontend (camelCase) types
 * Backend uses snake_case, Frontend uses camelCase
 */

import type {
  BackendUser,
  User,
  Role,
  Category,
  Sku,
  SkuStatus,
  GoodsReceipt,
  GoodsReceiptLine,
  CreateGoodsReceiptRequest,
  UpdateGoodsReceiptRequest,
  InventoryItem,
  InventoryBatch,
  Shift,
  Order,
  OrderItem,
  Payment,
  CsvPreviewResponse,
  CsvPreviewRow,
  CsvConfirmResponse,
  PaginatedResponse,
} from '@/types/api';

// ============================================================================
// User Transformers
// ============================================================================

export const transformBackendUser = (backend: BackendUser): User => ({
  id: backend.user_id,
  userId: backend.user_id,
  username: backend.username,
  fullName: backend.full_name,
  roles: backend.roles as Role[],
  status: backend.status,
  createdAt: backend.created_at,
});

export const transformUserToBackend = (user: Partial<User>): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  if (user.username !== undefined) result.username = user.username;
  if (user.fullName !== undefined) result.full_name = user.fullName;
  if (user.roles !== undefined) result.roles = user.roles;
  if (user.status !== undefined) result.status = user.status;
  return result;
};

// ============================================================================
// Category Transformers
// ============================================================================

// Backend CategoryService returns: {category_id, category_name, min_stock_default, near_expiry_days}
// Note: created_at is NOT returned by backend, so we use current timestamp as fallback
export interface BackendCategory {
  category_id: number;
  category_name: string;
  min_stock_default: number;
  near_expiry_days: number;
  created_at?: string;
}

export const transformBackendCategory = (backend: BackendCategory): Category => ({
  id: backend.category_id,
  categoryId: backend.category_id,
  name: backend.category_name,
  minStockDefault: backend.min_stock_default,
  nearExpiryDays: backend.near_expiry_days,
  createdAt: backend.created_at ?? new Date().toISOString(),
});

export const transformCategoryToBackend = (category: Partial<Category>): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  if (category.name !== undefined) result.category_name = category.name;
  if (category.minStockDefault !== undefined) result.min_stock_default = category.minStockDefault;
  if (category.nearExpiryDays !== undefined) result.near_expiry_days = category.nearExpiryDays;
  return result;
};

// ============================================================================
// SKU Transformers
// ============================================================================

// Backend SkuService returns: {sku_id, category_id, category_name, sku_name, barcode, internal_code, unit, price, has_expiry, min_stock, effective_min_stock, status, available_qty, created_at}
interface BackendSkuRaw {
  sku_id: number;
  category_id: number;
  category_name: string;
  sku_name: string;
  barcode: string | null;
  internal_code: string;
  unit: string;
  price: number;
  min_stock: number;
  effective_min_stock?: number;
  has_expiry: boolean;
  status: 'ACTIVE' | 'DISCONTINUED';
  available_qty: number;
  created_at: string;
}

export const transformBackendSku = (backend: BackendSkuRaw): Sku => ({
  id: backend.sku_id,
  skuId: backend.sku_id,
  categoryId: backend.category_id,
  categoryName: backend.category_name,
  name: backend.sku_name,
  barcode: backend.barcode,
  internalCode: backend.internal_code,
  unit: backend.unit,
  price: backend.price,
  minStock: backend.min_stock,
  effectiveMinStock: backend.effective_min_stock ?? backend.min_stock ?? 0,
  hasExpiry: backend.has_expiry,
  status: backend.status,
  currentStock: backend.available_qty,
  createdAt: backend.created_at,
});

export const transformSkuToBackend = (sku: Partial<Sku>): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  if (sku.categoryId !== undefined) result.category_id = sku.categoryId;
  if (sku.name !== undefined) result.sku_name = sku.name; // Backend expects sku_name, not name
  if (sku.barcode !== undefined) result.barcode = sku.barcode;
  if (sku.unit !== undefined) result.unit = sku.unit;
  if (sku.price !== undefined) result.price = sku.price;
  if (sku.minStock !== undefined) result.min_stock = sku.minStock;
  if (sku.hasExpiry !== undefined) result.has_expiry = sku.hasExpiry;
  if (sku.status !== undefined) result.status = sku.status;
  return result;
};

/**
 * Transform frontend CreateSkuRequest (camelCase) to backend payload (snake_case)
 * Backend expects: { category_id, sku_name, barcode, unit, price, min_stock, has_expiry }
 */
export const transformCreateSkuRequestToBackend = (payload: {
  category_id: number;
  name: string;
  barcode?: string;
  unit: string;
  price: number;
  min_stock?: number;
  has_expiry?: boolean;
}): Record<string, unknown> => ({
  category_id: payload.category_id,
  sku_name: payload.name, // Backend expects sku_name, not name
  unit: payload.unit,
  price: payload.price,
  ...(payload.barcode !== undefined && payload.barcode !== '' && { barcode: payload.barcode }), // Omit barcode if empty
  ...(payload.min_stock !== undefined && { min_stock: payload.min_stock }),
  ...(payload.has_expiry !== undefined && { has_expiry: payload.has_expiry }),
});

/**
 * Transform frontend UpdateSkuRequest (camelCase) to backend payload (snake_case)
 * Backend expects: { category_id?, sku_name?, barcode?, unit?, price?, min_stock?, has_expiry?, status? }
 * Note: For barcode, send empty string "" to clear it (backend converts "" → null)
 * Note: For min_stock, send null to clear it (backend accepts null)
 * Note: Price changes are now supported (Sprint 4)
 */
export const transformUpdateSkuRequestToBackend = (payload: {
  category_id?: number;
  name?: string;
  barcode?: string | null;
  unit?: string;
  price?: number;
  min_stock?: number | null;
  has_expiry?: boolean;
  status?: SkuStatus;
}): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  if (payload.category_id !== undefined) result.category_id = payload.category_id;
  if (payload.name !== undefined) result.sku_name = payload.name; // Backend expects sku_name, not name
  if (payload.unit !== undefined) result.unit = payload.unit;
  if (payload.price !== undefined) result.price = payload.price; // Price changes now supported
  if (payload.barcode !== undefined) result.barcode = payload.barcode; // Send "" to clear, null to keep unchanged
  if (payload.min_stock !== undefined) result.min_stock = payload.min_stock; // Send null to clear
  if (payload.has_expiry !== undefined) result.has_expiry = payload.has_expiry;
  if (payload.status !== undefined) result.status = payload.status;
  return result;
};

// ============================================================================
// Goods Receipt Transformers
// ============================================================================

// Backend getReceiptById returns:
// { receipt_id, delivery_note_no, status, created_by, created_by_name, created_at, confirmed_at, lines: [...] }
// Backend listReceipts returns (no lines):
// { receipt_id, delivery_note_no, status, created_by, created_by_name, line_count, total_qty, created_at, confirmed_at }
// NOTE: Backend does NOT return received_at, and lines do NOT have unit_price

interface BackendGoodsReceipt {
  receipt_id: number;
  delivery_note_no: string;
  status: 'DRAFT' | 'CONFIRMED';
  created_by: number; // user_id
  created_by_name: string;
  created_at: string;
  confirmed_at?: string;
  line_count?: number;  // from listReceipts
  total_qty?: number;   // from listReceipts
  lines?: BackendGoodsReceiptLine[];
}

interface BackendGoodsReceiptLine {
  line_id: number;
  sku_id: number;
  sku_name: string;
  barcode: string | null;
  internal_code: string;
  unit: string;
  has_expiry: boolean;
  batch_id: number | null;
  quantity: number;
  expiry_date: string | null;
  unit_price: number;
}

export const transformBackendGoodsReceipt = (backend: BackendGoodsReceipt): GoodsReceipt => ({
  id: backend.receipt_id,
  deliveryNoteNo: backend.delivery_note_no,
  status: backend.status,
  // Backend doesn't return received_at, use created_at as fallback
  receivedAt: backend.created_at,
  createdBy: {
    id: backend.created_by,
    userId: backend.created_by,
    username: '',
    fullName: backend.created_by_name,
    roles: [],
    status: 'ACTIVE' as const,
    createdAt: '',
  },
  lines: (backend.lines ?? []).map(transformBackendGoodsReceiptLine),
  createdAt: backend.created_at,
  confirmedAt: backend.confirmed_at,
  // For list view (no lines), use pre-calculated totals from backend
  lineCount: backend.line_count,
  totalQty: backend.total_qty,
});

export const transformBackendGoodsReceiptLine = (backend: BackendGoodsReceiptLine): GoodsReceiptLine => ({
  id: backend.line_id,
  skuId: backend.sku_id,
  skuName: backend.sku_name,
  // Combine barcode and internal_code for display
  skuBarcode: backend.barcode ?? backend.internal_code ?? '-',
  quantity: backend.quantity,
  unitPrice: backend.unit_price ?? 0,
  expiryDate: backend.expiry_date ?? undefined,
});

export const transformGoodsReceiptToBackend = (receipt: CreateGoodsReceiptRequest): Record<string, unknown> => ({
  delivery_note_no: receipt.delivery_note_no,
  received_at: receipt.received_at,
  lines: receipt.lines.map((line: { sku_id: number; quantity: number; unit_price: number; expiry_date?: string }) => ({
    sku_id: line.sku_id,
    quantity: line.quantity,
    unit_price: line.unit_price,
    expiry_date: line.expiry_date,
  })),
});

export const transformUpdateGoodsReceiptToBackend = (receipt: UpdateGoodsReceiptRequest): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  if (receipt.delivery_note_no !== undefined) result.delivery_note_no = receipt.delivery_note_no;
  if (receipt.received_at !== undefined) result.received_at = receipt.received_at;
  if (receipt.lines !== undefined) {
    result.lines = receipt.lines.map((line: { sku_id: number; quantity: number; unit_price: number; expiry_date?: string }) => ({
      sku_id: line.sku_id,
      quantity: line.quantity,
      unit_price: line.unit_price,
      expiry_date: line.expiry_date,
    }));
  }
  return result;
};

// ============================================================================
// Inventory Transformers
// ============================================================================

interface BackendInventoryItem {
  sku_id: number;
  sku_name: string;
  barcode: string | null;
  internal_code: string;
  unit: string;
  has_expiry: boolean;
  total_qty?: number;
  near_expiry_days?: number;
  available_qty: number;
  batches: BackendInventoryBatch[];
}

interface BackendInventoryBatch {
  batch_id: number;
  expiry_date: string | null;
  qty_on_hand: number;
  available_qty: number;
  is_expired: boolean;
  is_near_expiry: boolean;
}

export const transformBackendInventoryItem = (backend: BackendInventoryItem): InventoryItem => ({
  skuId: backend.sku_id,
  skuName: backend.sku_name,
  barcode: backend.barcode,
  internalCode: backend.internal_code,
  unit: backend.unit,
  hasExpiry: backend.has_expiry,
  totalQty: backend.total_qty ?? backend.batches.reduce((sum, b) => sum + Number(b.qty_on_hand ?? 0), 0),
  availableQty: backend.available_qty,
  batches: backend.batches.map(b => ({
    ...transformBackendInventoryBatch(b),
    nearExpiryDays: backend.near_expiry_days ?? 7,
  })),
});

export const transformBackendInventoryBatch = (backend: BackendInventoryBatch): InventoryBatch => ({
  batchId: backend.batch_id,
  expiryDate: backend.expiry_date,
  // Fallback chain: available_qty -> qty_on_hand -> 0
  // Backend may omit available_qty for some edge cases
  qtyOnHand: backend.qty_on_hand ?? 0,
  availableQty: backend.is_expired ? 0 : (backend.available_qty ?? backend.qty_on_hand ?? 0),
  isExpired: backend.is_expired,
  isNearExpiry: backend.is_near_expiry,
});

// ============================================================================
// Shift Transformers
// ============================================================================

// Backend ShiftService.getShiftById returns:
// shift_id, cashier_id, cashier_name, cashier_username,
// opened_at, opening_cash, closed_at,
// cash_sales, qr_sales, paid_orders_count,
// expected_cash_so_far, expected_cash, counted_cash, variance, variance_threshold,
// status, approved_by, approved_by_name, approved_at
// NOTE: approval_note is NOT returned by backend
interface BackendShift {
  shift_id: number;
  cashier_id: number;
  cashier_name: string;
  cashier_username: string;
  opened_at: string;
  opening_cash: number;
  closed_at: string | null;
  cash_sales: number;
  qr_sales: number;
  paid_orders_count: number;
  expected_cash_so_far: number;
  expected_cash: number | null;
  counted_cash: number | null;
  variance: number | null;
  variance_threshold: number;
  status: 'OPEN' | 'CLOSED' | 'PENDING_APPROVAL';
  approved_by: number | null;
  approved_by_name: string | null;
  approved_at: string | null;
}

/**
 * Safe number parsing - returns number (never NaN).
 * If value is null/undefined or NaN, returns 0.
 * Used for required numeric fields that should never be NaN in UI.
 */
const safeNum = (value: number | null | undefined): number => {
  if (value === null || value === undefined) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Safe optional number parsing - returns number | undefined.
 * Returns undefined if value is null/undefined or NaN.
 * Used for optional numeric fields like countedCash, variance.
 */
const safeNumOpt = (value: number | null | undefined): number | undefined => {
  if (value === null || value === undefined) return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
};

export const transformBackendShift = (backend: BackendShift): Shift => ({
  // Backend only returns shift_id, no id or shiftId fields
  id: safeNum(backend.shift_id),
  shiftId: safeNum(backend.shift_id),
  cashierId: safeNum(backend.cashier_id),
  cashierName: backend.cashier_name,
  openingCash: safeNum(backend.opening_cash),
  cashSales: safeNum(backend.cash_sales),
  qrSales: safeNum(backend.qr_sales),
  expectedCash: safeNum(backend.expected_cash ?? backend.expected_cash_so_far),
  countedCash: safeNumOpt(backend.counted_cash),
  variance: safeNumOpt(backend.variance),
  varianceThreshold: safeNum(backend.variance_threshold),
  status: backend.status,
  openedAt: backend.opened_at,
  closedAt: backend.closed_at ?? undefined,
  approvedAt: backend.approved_at ?? undefined,
  approvedByName: backend.approved_by_name ?? undefined,
});

// ============================================================================
// Order Transformers
// ============================================================================

// Backend SalesService.getOrder() returns:
// - order_id, ref_code, shift_id, status, total_amount, created_at, paid_at
// - items: [{ order_item_id, sku_id, sku_name, barcode, internal_code, unit, quantity, unit_price, line_total, available_qty }]
// - payment: { payment_id, method, amount, status, cash_given, change_amount, paid_at } (single object, NOT array)

interface BackendOrderItem {
  batches?: OrderItem['batches'];
  order_item_id: number;
  sku_id: number;
  sku_name: string;
  barcode: string | null;
  internal_code: string;
  unit: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  available_qty: number;
}

interface BackendPayment {
  payment_id: number;
  method: 'CASH' | 'QR';
  amount: number;
  status: Payment['status'];
  cash_given: number | null;
  change_amount: number | null;
  paid_at: string;
}

export const transformBackendOrder = (backend: any): Order => {
  if (!backend) return null as any;

  // Handle axios response wrapper if passed directly
  const data = backend.data || backend;

  // Transform payment (single object) to array format for frontend
  const payments: Payment[] = [];
  if (data.payment) {
    payments.push(transformBackendPayment(data.payment));
  }

  // Transform items
  const items: OrderItem[] = Array.isArray(data.items)
    ? data.items.map(transformBackendOrderItem)
    : [];

  // Calculate subtotal from items if not provided by backend
  // Backend provides total_amount, but subtotal is needed for POS UI
  const subtotal = items.length > 0
    ? items.reduce((sum, item) => sum + item.lineTotal, 0)
    : 0;

  // Total from backend is total_amount; fallback to subtotal
  const total = typeof data.total_amount === 'number' ? data.total_amount : subtotal;

  return {
    id: data.order_id ?? 0,
    orderId: data.order_id ?? 0,
    refCode: data.ref_code ?? '',
    shiftId: data.shift_id ?? 0,
    status: data.status ?? 'DRAFT',
    items,
    payments,
    subtotal,
    cashierName: data.cashier_name,
    discount: data.discount_amount ?? 0,
    total,
    createdAt: data.created_at ?? '',
    paidAt: data.paid_at ?? undefined,
  };
};

export const transformBackendOrderItem = (backend: BackendOrderItem): OrderItem => ({
  // Backend returns order_item_id, not id
  id: backend.order_item_id,
  itemId: backend.order_item_id,
  skuId: backend.sku_id,
  skuName: backend.sku_name,
  barcode: backend.barcode,
  unit: backend.unit,
  // Backend returns unit_price; fallback to line_total / quantity if unit_price missing
  price: typeof backend.unit_price === 'number' ? backend.unit_price : (backend.quantity > 0 ? backend.line_total / backend.quantity : 0),
  quantity: backend.quantity,
  lineTotal: backend.line_total,
  batchId: backend.batches?.[0]?.batch_id ?? 0,
  batches: backend.batches,
});

export const transformBackendPayment = (backend: BackendPayment): Payment => ({
  id: backend.payment_id,
  method: backend.method,
  amount: backend.amount,
  cashGiven: backend.cash_given ?? undefined,
  changeAmount: backend.change_amount ?? undefined,
  status: backend.status,
  createdAt: backend.paid_at,
});

// ============================================================================
// CSV Import Transformers
// ============================================================================

interface BackendCsvPreviewRow {
  row_number: number;
  category_name: string;
  sku_name: string;
  barcode: string;
  unit: string;
  price: number;
  min_stock: number;
  has_expiry: boolean;
  is_valid: boolean;
  error_message?: string;
}

export const transformBackendCsvPreviewRow = (backend: BackendCsvPreviewRow): CsvPreviewRow => ({
  rowNumber: backend.row_number,
  categoryName: backend.category_name,
  name: backend.sku_name,
  barcode: backend.barcode,
  unit: backend.unit,
  price: backend.price,
  minStock: backend.min_stock,
  hasExpiry: backend.has_expiry,
  isValid: backend.is_valid,
  errorReason: backend.error_message,
});

export const transformBackendCsvPreviewResponse = (backend: {
  import_id: string;
  total_rows: number;
  valid_count: number;
  error_count: number;
  rows: BackendCsvPreviewRow[];
}): CsvPreviewResponse => ({
  importId: backend.import_id,
  totalRows: backend.total_rows,
  validCount: backend.valid_count,
  errorCount: backend.error_count,
  rows: backend.rows.map(transformBackendCsvPreviewRow),
});

export const transformBackendCsvConfirmResponse = (backend: {
  saved_count: number;
  skipped_count: number;
  error_rows: BackendCsvPreviewRow[];
}): CsvConfirmResponse => ({
  savedCount: backend.saved_count,
  skippedCount: backend.skipped_count,
  errorRows: backend.error_rows.map(transformBackendCsvPreviewRow),
});

// ============================================================================
// Paginated Response Transformer
// ============================================================================

// Backend may return different pagination formats
// Standard: { data, total, page, size, total_pages }
// Simple (goods-receipts, inventory): { items, total } (no pagination info)
interface BackendPaginatedResponseStandard<T> {
  data: T[];
  total: number;
  page: number;
  size: number;
  total_pages: number;
}

interface BackendPaginatedResponseSimple<T> {
  items: T[];
  total: number;
}

type BackendPaginatedResponse<T> = BackendPaginatedResponseStandard<T> | BackendPaginatedResponseSimple<T>;

export const transformPaginatedResponse = <TBackend, TFrontend>(
  backend: BackendPaginatedResponse<TBackend>,
  transformer: (item: TBackend) => TFrontend,
  requestParams?: { page?: number; size?: number }
): PaginatedResponse<TFrontend> => {
  // Handle simple format: { items, total } - used by goods-receipts and inventory endpoints
  if ('items' in backend) {
    const page = requestParams?.page ?? 1;
    const size = requestParams?.size ?? backend.items.length;
    // Ensure size > 0 to avoid division by zero
    const safeSize = size > 0 ? size : 1;
    return {
      data: backend.items.map(transformer),
      total: backend.total,
      page,
      size,
      totalPages: Math.max(1, Math.ceil(backend.total / safeSize)),
    };
  }

  // Handle standard format: { data, total, page, size, total_pages }
  // Guard against missing or invalid fields
  const data = Array.isArray(backend.data) ? backend.data : [];
  const total = typeof backend.total === 'number' && backend.total >= 0 ? backend.total : 0;
  const page = typeof backend.page === 'number' && backend.page >= 1 ? backend.page : 1;
  const size = typeof backend.size === 'number' && backend.size >= 1 ? backend.size : data.length || 1;
  const totalPages = typeof backend.total_pages === 'number' && backend.total_pages >= 1
    ? backend.total_pages
    : Math.max(1, Math.ceil(total / size));

  return {
    data: data.map(transformer),
    total,
    page,
    size,
    totalPages,
  };
};

// ============================================================================
// Generic snake_case to camelCase converter (for dynamic objects)
// ============================================================================

export const snakeToCamel = (str: string): string => {
  return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
};

export const camelToSnake = (str: string): string => {
  return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
};

export const transformKeysToCamel = <T extends Record<string, unknown>>(obj: T): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    const camelKey = snakeToCamel(key);
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      result[camelKey] = transformKeysToCamel(value as Record<string, unknown>);
    } else if (Array.isArray(value)) {
      result[camelKey] = value.map((item) =>
        item !== null && typeof item === 'object' ? transformKeysToCamel(item as Record<string, unknown>) : item
      );
    } else {
      result[camelKey] = value;
    }
  }
  return result;
};

export const transformKeysToSnake = <T extends Record<string, unknown>>(obj: T): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    const snakeKey = camelToSnake(key);
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      result[snakeKey] = transformKeysToSnake(value as Record<string, unknown>);
    } else if (Array.isArray(value)) {
      result[snakeKey] = value.map((item) =>
        item !== null && typeof item === 'object' ? transformKeysToSnake(item as Record<string, unknown>) : item
      );
    } else {
      result[snakeKey] = value;
    }
  }
  return result;
};