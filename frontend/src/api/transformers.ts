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

interface BackendGoodsReceipt {
  id: number;
  delivery_note_no: string;
  status: 'DRAFT' | 'CONFIRMED';
  received_at: string;
  created_by: BackendUser;
  lines: BackendGoodsReceiptLine[];
  created_at: string;
  confirmed_at?: string;
}

interface BackendGoodsReceiptLine {
  id: number;
  sku_id: number;
  sku_name: string;
  sku_barcode: string | null;
  quantity: number;
  unit_price: number;
  expiry_date?: string;
}

export const transformBackendGoodsReceipt = (backend: BackendGoodsReceipt): GoodsReceipt => ({
  id: backend.id,
  deliveryNoteNo: backend.delivery_note_no,
  status: backend.status,
  receivedAt: backend.received_at,
  createdBy: transformBackendUser(backend.created_by),
  lines: backend.lines.map(transformBackendGoodsReceiptLine),
  createdAt: backend.created_at,
  confirmedAt: backend.confirmed_at,
});

export const transformBackendGoodsReceiptLine = (backend: BackendGoodsReceiptLine): GoodsReceiptLine => ({
  id: backend.id,
  skuId: backend.sku_id,
  skuName: backend.sku_name,
  skuBarcode: backend.sku_barcode,
  quantity: backend.quantity,
  unitPrice: backend.unit_price,
  expiryDate: backend.expiry_date,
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
  total_qty: number;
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
  totalQty: backend.total_qty,
  availableQty: backend.available_qty,
  batches: backend.batches.map(transformBackendInventoryBatch),
});

export const transformBackendInventoryBatch = (backend: BackendInventoryBatch): InventoryBatch => ({
  batchId: backend.batch_id,
  expiryDate: backend.expiry_date,
  qtyOnHand: backend.qty_on_hand,
  availableQty: backend.available_qty,
  isExpired: backend.is_expired,
  isNearExpiry: backend.is_near_expiry,
});

// ============================================================================
// Shift Transformers
// ============================================================================

interface BackendShift {
  id: number;
  cashier_id: number;
  cashier_name: string;
  opening_cash: number;
  cash_sales: number;
  qr_sales: number;
  expected_cash: number;
  counted_cash?: number;
  variance?: number;
  status: 'OPEN' | 'CLOSED' | 'PENDING_APPROVAL';
  opened_at: string;
  closed_at?: string;
  approved_at?: string;
  approved_by?: BackendUser;
  approval_note?: string;
}

export const transformBackendShift = (backend: BackendShift): Shift => ({
  id: backend.id,
  shiftId: backend.id,
  cashierId: backend.cashier_id,
  cashierName: backend.cashier_name,
  openingCash: backend.opening_cash,
  cashSales: backend.cash_sales,
  qrSales: backend.qr_sales,
  expectedCash: backend.expected_cash,
  countedCash: backend.counted_cash,
  variance: backend.variance,
  status: backend.status,
  openedAt: backend.opened_at,
  closedAt: backend.closed_at,
  approvedAt: backend.approved_at,
  approvedBy: backend.approved_by ? transformBackendUser(backend.approved_by) : undefined,
  approvalNote: backend.approval_note,
});

// ============================================================================
// Order Transformers
// ============================================================================

interface BackendOrder {
  id: number;
  ref_code: string;
  shift_id: number;
  status: 'OPEN' | 'PAID' | 'CANCELLED';
  items: BackendOrderItem[];
  payments: BackendPayment[];
  subtotal: number;
  total: number;
  created_at: string;
  paid_at?: string;
}

interface BackendOrderItem {
  id: number;
  sku_id: number;
  sku_name: string;
  barcode: string | null;
  unit: string;
  price: number;
  quantity: number;
  line_total: number;
  batch_id: number;
}

interface BackendPayment {
  id: number;
  method: 'CASH' | 'QR';
  amount: number;
  change_amount?: number;
  status: 'SUCCESS';
  created_at: string;
}

export const transformBackendOrder = (backend: BackendOrder): Order => ({
  id: backend.id,
  orderId: backend.id,
  refCode: backend.ref_code,
  shiftId: backend.shift_id,
  status: backend.status,
  items: backend.items.map(transformBackendOrderItem),
  payments: backend.payments.map(transformBackendPayment),
  subtotal: backend.subtotal,
  total: backend.total,
  createdAt: backend.created_at,
  paidAt: backend.paid_at,
});

export const transformBackendOrderItem = (backend: BackendOrderItem): OrderItem => ({
  id: backend.id,
  itemId: backend.id,
  skuId: backend.sku_id,
  skuName: backend.sku_name,
  barcode: backend.barcode,
  unit: backend.unit,
  price: backend.price,
  quantity: backend.quantity,
  lineTotal: backend.line_total,
  batchId: backend.batch_id,
});

export const transformBackendPayment = (backend: BackendPayment): Payment => ({
  id: backend.id,
  method: backend.method,
  amount: backend.amount,
  changeAmount: backend.change_amount,
  status: backend.status,
  createdAt: backend.created_at,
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
// Users list: { items, total } (no pagination info)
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
  // Handle simple format: { items, total }
  if ('items' in backend) {
    const page = requestParams?.page ?? 1;
    const size = requestParams?.size ?? backend.items.length;
    return {
      data: backend.items.map(transformer),
      total: backend.total,
      page,
      size,
      totalPages: size > 0 ? Math.ceil(backend.total / size) : 1,
    };
  }

  // Handle standard format: { data, total, page, size, total_pages }
  return {
    data: backend.data.map(transformer),
    total: backend.total,
    page: backend.page,
    size: backend.size,
    totalPages: backend.total_pages,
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