/**
 * Frontend API Types - camelCase versions of backend types
 * These are used throughout the frontend application
 */

import type { Role, UserStatus, GoodsReceiptStatus, ShiftStatus, OrderStatus, PaymentMethod, SkuStatus } from './enums';

export type { Role, UserStatus, GoodsReceiptStatus, ShiftStatus, OrderStatus, PaymentMethod, SkuStatus };

// Backend snake_case types (for transformers)
export interface BackendSku {
  id: number;
  category_id: number;
  category_name: string;
  name: string;
  barcode: string | null;
  internal_code: string;
  unit: string;
  price: number;
  min_stock: number;
  has_expiry: boolean;
  status: SkuStatus;
  current_stock: number;
  created_at: string;
}

// ============================================================================
// Base Types
// ============================================================================

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  size: number;
  totalPages: number;
}

// ============================================================================
// Auth Types
// ============================================================================

export interface BackendUser {
  user_id: number;
  username: string;
  full_name: string;
  roles: string[]; // Role[]
  status: UserStatus;
  created_at: string;
}

export interface User {
  id: number;
  userId: number; // alias for compatibility
  username: string;
  fullName: string;
  roles: Role[];
  status: UserStatus;
  createdAt: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  user: User;
}

// ============================================================================
// Category Types
// ============================================================================

export interface Category {
  id: number;
  categoryId: number; // alias
  name: string;
  minStockDefault: number;
  nearExpiryDays: number;
  createdAt: string;
}

// ============================================================================
// SKU Types
// ============================================================================

export interface Sku {
  id: number;
  skuId: number; // alias
  categoryId: number;
  categoryName: string;
  name: string;
  barcode: string | null;
  internalCode: string; // NBxxxxxxxx
  unit: string;
  price: number; // integer VND
  minStock: number;
  effectiveMinStock?: number;
  hasExpiry: boolean;
  status: SkuStatus;
  currentStock: number; // available_qty
  createdAt: string;
}

export interface SkuListParams {
  q?: string;
  category_id?: number;
  status?: SkuStatus;
  page?: number;
  size?: number;
}

export interface CreateSkuRequest {
  category_id: number;
  name: string;
  barcode?: string;
  unit: string;
  price: number;
  min_stock?: number;
  has_expiry?: boolean;
}

export interface UpdateSkuRequest {
  category_id?: number;
  name?: string;
  barcode?: string;
  unit?: string;
  price?: number;
  min_stock?: number;
  has_expiry?: boolean;
  status?: SkuStatus;
}

// ============================================================================
// Goods Receipt Types
// ============================================================================

export interface GoodsReceiptLine {
  id: number;
  skuId: number;
  skuName: string;
  skuBarcode: string | null;
  quantity: number;
  unitPrice: number; // integer VND
  expiryDate?: string; // YYYY-MM-DD (required if SKU.hasExpiry)
}

export interface GoodsReceipt {
  id: number;
  deliveryNoteNo: string;
  status: GoodsReceiptStatus;
  receivedAt: string; // ISO 8601 +07:00
  createdBy: User; // cashier info
  lines: GoodsReceiptLine[];
  createdAt: string;
  confirmedAt?: string;
  // For list view (no lines populated), use pre-calculated totals from backend
  lineCount?: number;
  totalQty?: number;
}

export interface CreateGoodsReceiptRequest {
  delivery_note_no: string;
  received_at: string; // ISO 8601
  lines: Array<{
    sku_id: number;
    quantity: number;
    unit_price: number;
    expiry_date?: string; // required if SKU.has_expiry
  }>;
}

export interface UpdateGoodsReceiptRequest {
  delivery_note_no?: string;
  received_at?: string;
  lines?: CreateGoodsReceiptRequest['lines'];
}

// ============================================================================
// Inventory Types
// ============================================================================

export interface InventoryBatch {
  nearExpiryDays?: number;
  batchId: number;
  expiryDate?: string | null; // YYYY-MM-DD | null (no-expiry merged)
  qtyOnHand: number;
  availableQty: number; // 0 if expired
  isExpired: boolean;
  isNearExpiry: boolean; // within near_expiry_days
}

export interface InventoryItem {
  skuId: number;
  skuName: string;
  barcode: string | null;
  internalCode: string;
  unit: string;
  hasExpiry: boolean;
  totalQty: number; // sum of all batches
  availableQty: number; // non-expired batches
  batches: InventoryBatch[];
}

// ============================================================================
// Shift Types
// ============================================================================

export interface Shift {
  id: number;
  shiftId: number; // alias
  cashierId: number;
  cashierName: string;
  openingCash: number;
  cashSales: number; // tiền mặt thu trong ca
  qrSales: number; // tiền QR (không vào két)
  expectedCash: number; // openingCash + cashSales
  countedCash?: number;
  variance?: number; // countedCash - expectedCash
  varianceThreshold?: number; // ngưỡng chênh lệch cho phép (mặc định 50,000đ)
  status: ShiftStatus;
  openedAt: string;
  closedAt?: string;
  approvedAt?: string;
  approvedBy?: User;
  approvedByName?: string; // tên người duyệt (từ backend)
  approvalNote?: string;
}

export interface OpenShiftRequest {
  opening_cash: number;
}

export interface CloseShiftRequest {
  counted_cash: number;
}

export interface ApproveShiftRequest {
  note?: string;
}

// ============================================================================
// Order Types
// ============================================================================

export interface OrderItem {
  id: number;
  itemId: number; // alias
  skuId: number;
  skuName: string;
  barcode: string | null;
  unit: string;
  price: number; // unit price at time of sale
  quantity: number;
  lineTotal: number;
  batchId: number; // First lot, if any
  batches?: { batch_id: number; quantity: number; expiry_date: string | null }[];
}

export interface Payment {
  id: number;
  method: PaymentMethod;
  amount: number;
  cashGiven?: number;
  changeAmount?: number; // for CASH
  status: 'SUCCESS' | 'PENDING' | 'CANCELLED' | 'FAILED' | 'EXPIRED';
  createdAt: string;
}

export interface Order {
  id: number;
  orderId: number; // alias
  refCode: string; // HD{yyMMdd}{order_id padded 5}
  shiftId: number;
  status: OrderStatus;
  items: OrderItem[];
  payments: Payment[];
  subtotal: number;
  cashierName?: string;
  discount?: number;
  total: number;
  createdAt: string;
  paidAt?: string;
}

export interface AddOrderItemRequest {
  sku_id?: number;
  code?: string; // barcode or internal code
  quantity: number;
}

export interface UpdateOrderItemRequest {
  quantity: number;
}

export interface CashPaymentRequest {
  cash_given: number;
  expected_total?: number;
}

// ============================================================================
// CSV Import Types
// ============================================================================

export interface CsvPreviewRow {
  rowNumber: number;
  categoryName: string;
  name: string;
  barcode: string;
  unit: string;
  price: number;
  minStock: number;
  hasExpiry: boolean;
  isValid: boolean;
  errorReason?: string; // e.g., "DUPLICATE_BARCODE", "VALIDATION_ERROR"
}

export interface CsvPreviewResponse {
  importId: string;
  totalRows: number;
  validCount: number;
  errorCount: number;
  rows: CsvPreviewRow[];
}

export interface CsvConfirmResponse {
  savedCount: number;
  skippedCount: number;
  errorRows: CsvPreviewRow[]; // downloadable as CSV
}

// ============================================================================
// Error Types
// ============================================================================

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

// Error code mapping to Vietnamese messages (from CLAUDE.md)
export const ERROR_MESSAGES: Record<string, string> = {
  BAD_CREDENTIALS: 'Sai tên đăng nhập hoặc mật khẩu',
  ACCOUNT_LOCKED: 'Tài khoản đã bị khóa',
  UNAUTHENTICATED: 'Phiên đăng nhập hết hạn',
  FORBIDDEN: 'Không có quyền thực hiện thao tác này',
  DUPLICATE_USERNAME: 'Tên đăng nhập đã tồn tại',
  DUPLICATE_BARCODE: 'Mã vạch đã tồn tại',
  DUPLICATE_DELIVERY_NOTE: 'Số chứng từ nhập kho đã tồn tại',
  MISSING_EXPIRY: 'Sản phẩm có hạn sử dụng phải nhập ngày hết hạn',
  EXPIRED_STOCK: 'Sản phẩm đã hết hạn',
  OUT_OF_STOCK: 'Không đủ hàng trong kho',
  CASH_INSUFFICIENT: 'Tiền khách đưa chưa đủ',
  SHIFT_NOT_OPEN: 'Chưa mở ca hoặc ca đã đóng',
  SHIFT_ALREADY_OPEN: 'Đã có ca đang mở',
  ORDER_NOT_PAYABLE: 'Đơn hàng không thể thanh toán',
  LAST_OWNER: 'Không thể khóa/gỡ Chủ cửa hàng cuối cùng',
  VALIDATION_ERROR: 'Dữ liệu không hợp lệ',
  CSV_MISSING_COLUMN: 'File CSV thiếu cột bắt buộc',
  BARCODE_NOT_FOUND: 'Không tìm thấy mã vạch',
  ITEM_DISCONTINUED: 'Hàng đã ngừng bán',
  RECEIPT_ALREADY_CONFIRMED: 'Phiếu nhập đã được xác nhận',
  SHIFT_NOT_PENDING_APPROVAL: 'Ca không ở trạng thái chờ duyệt',
};

export const getErrorMessage = (code: string): string => {
  return ERROR_MESSAGES[code] ?? 'Đã có lỗi xảy ra';
};