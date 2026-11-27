# CLAUDE.md — TapHoa Frontend Development Guide

> **QUAN TRỌNG:** Khi phát triển Frontend, **CHỈ ĐỌC FILE NÀY VÀ THƯ MỤC `frontend/`**. Không tự ý đọc lại `backend/` trừ khi thực sự cần thiết phải tham chiếu (ví dụ: debug lỗi API, xác nhận contract).Tuyệt đối không tự code tính năng của các phase sau nếu chưa được yêu cầu. Khi chạy lệnh shell trên Windows/Bash, luôn dùng dấu `/` cho đường dẫn (ví dụ `/c/Users/...`) và kiểm tra thư mục tồn tại trước.

# Project Rules (TapHoa Frontend)
- Làm việc nghiêm ngặt theo từng Phase được giao; tuyệt đối không tự ý code trước tính năng/page của các phase sau.
- Các trang chưa tới phase chỉ dùng placeholder tối giản nếu cần cho routing.
- Khi chạy lệnh Bash trên Windows, luôn dùng dấu `/` cho đường dẫn (ví dụ `/c/Users/...`) và kiểm tra `pwd` trước.
- Kết thúc mỗi phase phải chạy `tsc --noEmit` và `npm run lint`, sau đó dừng lại chờ xác nhận trước khi sang phase tiếp theo.

## 1. Cấu trúc thư mục (Folder Structure)

```
taphoa/
├── backend/                    # Backend PHP (XAMPP) — KHÔNG ĐỌC KHI CODE FE
│   ├── public/index.php        # Entry point, router
│   ├── src/                    # Modules: auth, user, catalog, inventory, sales, shift, audit, common
│   ├── tests/                  # 35 tests pass
│   └── storage/imports/        # CSV preview temp files (TTL 30min)
├── database/
│   ├── migrations/             # V1__erd_v1.sql, V2__seed_base.sql
│   └── migrate.php
├── docs/
│   ├── API.md                  # 45 endpoints contract
│   ├── TRACEABILITY.md         # AC ↔ Test mapping
│   ├── DEMO.md                 # 9-step demo script
│   └── DECISIONS.md            # Architecture decisions
├── frontend/                   # ==== CHỈ LÀM VIỆC Ở ĐÂY ====
│   ├── public/
│   ├── src/
│   │   ├── api/                # Axios client, endpoints, transformers
│   │   ├── components/
│   │   │   ├── ui/             # Base: Button, Input, Table, Modal, Badge, Toast...
│   │   │   ├── layout/         # Sidebar, Topbar, AuthLayout, MainLayout, POSLayout
│   │   │   ├── forms/          # FormField, FormSelect, FormCheckbox...
│   │   │   ├── data-display/   # Badge, Avatar, StatCard, DataTable...
│   │   │   └── feedback/       # Toast, Alert, Skeleton, Spinner...
│   │   ├── features/           # Feature modules
│   │   │   ├── auth/
│   │   │   ├── users/
│   │   │   ├── catalog/
│   │   │   ├── inventory/
│   │   │   ├── sales/
│   │   │   └── shift/
│   │   ├── hooks/              # useAuth, usePermissions, useApi, useDebounce...
│   │   ├── layouts/            # AuthLayout, MainLayout, POSLayout
│   │   ├── pages/              # Route-level pages
│   │   ├── router/             # routes.tsx, ProtectedRoute.tsx
│   │   ├── stores/             # authStore, shiftStore, uiStore (Zustand)
│   │   ├── types/              # api.ts, enums.ts, domain.ts
│   │   ├── utils/              # permissions, format, cn, constants
│   │   ├── styles/             # globals.css (Tailwind entry)
│   │   ├── providers/          # QueryProvider, AuthProvider
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── .env
├── sample-data/                # skus_300.csv, skus_broken_header.csv
└── deploy-xampp.ps1            # Deploy script
```

---

## 2. Design System & POS UX Summary (`frontend/DESIGN_SYSTEM.md`)
- **Three-Layer Token Architecture:** Primitive → Semantic → Component.
- **High Contrast & Clarity:** Tối ưu cho môi trường bán lẻ ánh sáng phức tạp, font `Inter`, màu sắc nhận diện rõ ràng (Primary Blue `#2563EB`, Success Green, Warning Amber, Danger Red).
- **POS Speed & Shortcuts:** Tối ưu thao tác thu ngân (barcode scanner tự focus, phím tắt F9 thanh toán, Enter, Escape).
- **FEFO & Batch Alerts:** Hiển thị rõ trạng thái lô hàng (hết hạn đỏ, cận date vàng, an toàn xanh) theo cơ chế First Expired First Out.
- **Shift Reconciliation Control:** Ngưỡng kiểm soát lệch két 50,000 VND (tự động đóng ca nếu $\le$ 50k, chuyển PENDING_APPROVAL nếu > 50k).
- **RBAC Enforcement:** Tự động ẩn/hiện tính năng theo 3 vai trò: `OWNER`, `CASHIER`, `WAREHOUSE`.
| `Dialog` | `Dialog` | default, fullscreen (POS) |
| `Badge` | - | default, success, warning, danger, outline |
| `Toast` | `Toast` | success, error, warning, info |
| `Tooltip` | `Tooltip` | default |
| `DropdownMenu` | `DropdownMenu` | - |
| `Tabs` | `Tabs` | default |
| `Card` | - | default, padded |
| `Skeleton` | - | text, circular, rectangular |
| `Avatar` | `Avatar` | default, fallback |

### 2.4 Utility Functions

```typescript
// src/utils/cn.ts
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

// src/utils/format.ts
export const formatCurrency = (amount: number) => 
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);

export const formatDateTime = (iso: string) => 
  format(new Date(iso), 'dd/MM/yyyy HH:mm', { timeZone: 'Asia/Ho_Chi_Minh' });

export const formatDate = (iso: string) => 
  format(new Date(iso), 'dd/MM/yyyy', { timeZone: 'Asia/Ho_Chi_Minh' });
```

---

## 3. API Endpoints & Request/Response Types

**Base URL:** `/api/v1` (proxied từ Vite dev server → `http://localhost/taphoa/api/v1`)  
**Auth:** Cookie `taphoa_token` (HttpOnly, SameSite=Strict, JWT HS256, payload `{uid}`, TTL 8h)  
**Format:** JSON UTF-8, datetime ISO 8601 +07:00, tiền = integer (đồng)  
**Error:** `{ code, message, details? }`

### 3.1 Auth Module (`/auth`)

| Endpoint | Method | Request | Response |
|----------|--------|---------|----------|
| `/auth/login` | POST | `{ username, password }` | `BackendUser` |
| `/auth/logout` | POST | - | `void` |
| `/auth/me` | GET | - | `BackendUser` |

**BackendUser (snake_case from API):**
```typescript
interface BackendUser {
  user_id: number;
  username: string;
  full_name: string;
  roles: string[];           // ['OWNER'] | ['CASHIER'] | ['WAREHOUSE'] | ['OWNER','CASHIER']...
  status: 'ACTIVE' | 'LOCKED';
  created_at: string;        // ISO 8601 +07:00
}
```

**Frontend User (camelCase):**
```typescript
interface User {
  id: number;
  userId: number;            // alias for compatibility
  username: string;
  fullName: string;
  roles: Role[];
  status: 'ACTIVE' | 'LOCKED';
  createdAt: string;
}
type Role = 'OWNER' | 'CASHIER' | 'WAREHOUSE';
```

---

### 3.2 Users Module (`/users`) — OWNER only

| Endpoint | Method | Request | Response |
|----------|--------|---------|----------|
| `/users` | GET | query: `page?, size?` | `PaginatedResponse<User>` |
| `/users` | POST | `{ username, password, full_name, roles: Role[] }` | `User` |
| `/users/{id}` | PATCH | `{ full_name?, roles?, status? }` | `User` |
| `/users/{id}/roles` | PUT | `{ roles: Role[] }` | `User` |
| `/users/{id}/reset-password` | POST | - | `{ temp_password: string }` |

**PaginatedResponse:**
```typescript
interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  size: number;
  totalPages: number;
}
```

---

### 3.3 Categories Module (`/categories`)

| Endpoint | Method | Request | Response |
|----------|--------|---------|----------|
| `/categories` | GET | - | `Category[]` |
| `/categories` | POST | `{ name, min_stock_default?, near_expiry_days? }` | `Category` |
| `/categories/{id}` | PATCH | `{ name?, min_stock_default?, near_expiry_days? }` | `Category` |

**Category:**
```typescript
interface Category {
  id: number;
  categoryId: number;        // alias
  name: string;
  minStockDefault: number;
  nearExpiryDays: number;
  createdAt: string;
}
```

---

### 3.4 SKUs Module (`/skus`)

| Endpoint | Method | Request | Response |
|----------|--------|---------|----------|
| `/skus` | GET | `q?, category_id?, status?, page?, size?` | `PaginatedResponse<Sku>` |
| `/skus/by-code/{code}` | GET | - | `Sku` |
| `/skus` | POST | `{ category_id, name, barcode?, unit, price, min_stock?, has_expiry? }` | `Sku` |
| `/skus/{id}` | PATCH | `{ category_id?, name?, barcode?, unit?, price?, min_stock?, has_expiry?, status? }` | `Sku` |

**Sku (frontend camelCase):**
```typescript
interface Sku {
  id: number;
  skuId: number;             // alias
  categoryId: number;
  categoryName: string;
  name: string;
  barcode: string | null;
  internalCode: string;      // NBxxxxxxxx
  unit: string;
  price: number;             // integer VND
  minStock: number;
  hasExpiry: boolean;
  status: 'ACTIVE' | 'DISCONTINUED';
  currentStock: number;      // available_qty
  createdAt: string;
}
```

---

### 3.5 CSV Import Module (`/skus/import`) — OWNER only

| Endpoint | Method | Request | Response |
|----------|--------|---------|----------|
| `/skus/import/preview` | POST | `FormData` (file: CSV) | `CsvPreviewResponse` |
| `/skus/import/confirm` | POST | `{ import_id: string }` | `CsvConfirmResponse` |

**CsvPreviewResponse:**
```typescript
interface CsvPreviewResponse {
  import_id: string;
  total_rows: number;
  valid_count: number;
  error_count: number;
  rows: CsvPreviewRow[];
}

interface CsvPreviewRow {
  row_number: number;
  category_name: string;
  name: string;
  barcode: string;
  unit: string;
  price: number;
  min_stock: number;
  has_expiry: boolean;
  is_valid: boolean;
  error_reason?: string;     // e.g., "DUPLICATE_BARCODE", "VALIDATION_ERROR"
}
```

**CsvConfirmResponse:**
```typescript
interface CsvConfirmResponse {
  saved_count: number;
  skipped_count: number;
  error_rows: CsvPreviewRow[];  // downloadable as CSV
}
```

---

### 3.6 Goods Receipts Module (`/goods-receipts`) — WAREHOUSE, OWNER

| Endpoint | Method | Request | Response |
|----------|--------|---------|----------|
| `/goods-receipts` | GET | `page?, size?` | `PaginatedResponse<GoodsReceipt>` |
| `/goods-receipts/{id}` | GET | - | `GoodsReceipt` |
| `/goods-receipts` | POST | `CreateGoodsReceiptRequest` | `GoodsReceipt` |
| `/goods-receipts/{id}` | PATCH | `UpdateGoodsReceiptRequest` | `GoodsReceipt` |
| `/goods-receipts/{id}/confirm` | POST | - | `GoodsReceipt` |

**GoodsReceipt:**
```typescript
interface GoodsReceipt {
  id: number;
  deliveryNoteNo: string;
  status: 'DRAFT' | 'CONFIRMED';
  receivedAt: string;        // ISO 8601 +07:00
  createdBy: User;           // cashier info
  lines: GoodsReceiptLine[];
  createdAt: string;
  confirmedAt?: string;
}

interface GoodsReceiptLine {
  id: number;
  skuId: number;
  skuName: string;
  skuBarcode: string | null;
  quantity: number;
  unitPrice: number;         // integer VND
  expiryDate?: string;       // YYYY-MM-DD (required if SKU.hasExpiry)
}

interface CreateGoodsReceiptRequest {
  delivery_note_no: string;
  received_at: string;       // ISO 8601
  lines: Array<{
    sku_id: number;
    quantity: number;
    unit_price: number;
    expiry_date?: string;    // required if SKU.has_expiry
  }>;
}
```

---

### 3.7 Inventory Module (`/inventory`) — OWNER, CASHIER, WAREHOUSE (read-only)

| Endpoint | Method | Request | Response |
|----------|--------|---------|----------|
| `/inventory` | GET | `q?, page?, size?` | `PaginatedResponse<InventoryItem>` |

**InventoryItem:**
```typescript
interface InventoryItem {
  skuId: number;
  skuName: string;
  barcode: string | null;
  internalCode: string;
  unit: string;
  hasExpiry: boolean;
  totalQty: number;          // sum of all batches
  availableQty: number;      // non-expired batches
  batches: InventoryBatch[];
}

interface InventoryBatch {
  batchId: number;
  expiryDate?: string;       // YYYY-MM-DD | null (no-expiry merged)
  qtyOnHand: number;
  availableQty: number;      // 0 if expired
  isExpired: boolean;
  isNearExpiry: boolean;     // within near_expiry_days
}
```

---

### 3.8 Shifts Module (`/shifts`) — CASHIER, OWNER

| Endpoint | Method | Request | Response |
|----------|--------|---------|----------|
| `/shifts/open` | POST | `{ opening_cash: number }` | `Shift` |
| `/shifts/current` | GET | - | `Shift` |
| `/shifts` | GET | `status?` | `Shift[]` |
| `/shifts/{id}/close` | POST | `{ counted_cash: number }` | `Shift` |
| `/shifts/{id}/approve` | POST | `{ note?: string }` | `Shift` |

**Shift:**
```typescript
interface Shift {
  id: number;
  shiftId: number;           // alias
  cashierId: number;
  cashierName: string;
  openingCash: number;
  cashSales: number;         // tiền mặt thu trong ca
  qrSales: number;           // tiền QR (không vào két)
  expectedCash: number;      // openingCash + cashSales
  countedCash?: number;
  variance?: number;         // countedCash - expectedCash
  status: 'OPEN' | 'CLOSED' | 'PENDING_APPROVAL';
  openedAt: string;
  closedAt?: string;
  approvedAt?: string;
  approvedBy?: User;
  approvalNote?: string;
}
```

**Variance threshold:** `50,000 VND` — nếu `|variance| <= 50000` → auto `CLOSED`, ngược lại `PENDING_APPROVAL`

---

### 3.9 Sales/Orders Module (`/orders`) — CASHIER

| Endpoint | Method | Request | Response |
|----------|--------|---------|----------|
| `/orders` | POST | - | `Order` |
| `/orders/{id}` | GET | - | `Order` |
| `/orders/{id}/items` | POST | `{ sku_id?, code?, quantity }` | `Order` |
| `/orders/{id}/items/{itemId}` | PATCH | `{ quantity }` | `Order` |
| `/orders/{id}/items/{itemId}` | DELETE | - | `Order` |
| `/orders/{id}/cancel` | POST | - | `Order` |
| `/orders/{id}/payments/cash` | POST | `{ cash_given: number }` | `Order` (with payment) |

**Order:**
```typescript
interface Order {
  id: number;
  orderId: number;           // alias
  refCode: string;           // HD{yyMMdd}{order_id padded 5}
  shiftId: number;
  status: 'OPEN' | 'PAID' | 'CANCELLED';
  items: OrderItem[];
  payments: Payment[];
  subtotal: number;
  total: number;
  createdAt: string;
  paidAt?: string;
}

interface OrderItem {
  id: number;
  itemId: number;            // alias
  skuId: number;
  skuName: string;
  barcode: string | null;
  unit: string;
  price: number;             // unit price at time of sale
  quantity: number;
  lineTotal: number;
  batchId: number;           // FEFO batch used
}

interface Payment {
  id: number;
  method: 'CASH' | 'QR';
  amount: number;            // cash_given for CASH
  changeAmount?: number;     // for CASH
  status: 'SUCCESS';
  createdAt: string;
}

interface CashPaymentRequest {
  cash_given: number;
}
```

---

### 3.10 Error Codes (Mapping to Vietnamese)

| Code | Vietnamese Message |
|------|-------------------|
| `BAD_CREDENTIALS` | "Sai tên đăng nhập hoặc mật khẩu" |
| `ACCOUNT_LOCKED` | "Tài khoản đã bị khóa" |
| `UNAUTHENTICATED` | "Phiên đăng nhập hết hạn" |
| `FORBIDDEN` | "Không có quyền thực hiện thao tác này" |
| `DUPLICATE_USERNAME` | "Tên đăng nhập đã tồn tại" |
| `DUPLICATE_BARCODE` | "Mã vạch đã tồn tại" |
| `DUPLICATE_DELIVERY_NOTE` | "Số chứng từ nhập kho đã tồn tại" |
| `MISSING_EXPIRY` | "Sản phẩm có hạn sử dụng phải nhập ngày hết hạn" |
| `EXPIRED_STOCK` | "Sản phẩm đã hết hạn" |
| `OUT_OF_STOCK` | "Không đủ hàng trong kho" |
| `CASH_INSUFFICIENT` | "Tiền khách đưa chưa đủ" |
| `SHIFT_NOT_OPEN` | "Chưa mở ca hoặc ca đã đóng" |
| `SHIFT_ALREADY_OPEN` | "Đã có ca đang mở" |
| `ORDER_NOT_PAYABLE` | "Đơn hàng không thể thanh toán" |
| `LAST_OWNER` | "Không thể khóa/gỡ Chủ cửa hàng cuối cùng" |
| `VALIDATION_ERROR` | "Dữ liệu không hợp lệ" |
| `CSV_MISSING_COLUMN` | "File CSV thiếu cột bắt buộc" |
| `BARCODE_NOT_FOUND` | "Không tìm thấy mã vạch" |
| `ITEM_DISCONTINUED` | "Hàng đã ngừng bán" |
| `RECEIPT_ALREADY_CONFIRMED` | "Phiếu nhập đã được xác nhận" |
| `SHIFT_NOT_PENDING_APPROVAL` | "Ca không ở trạng thái chờ duyệt" |

---

## 4. Routing & RBAC

### 4.1 Route Structure

```
/login                    → AuthLayout + LoginPage (public)
/                         → ProtectedRoute + MainLayout → redirect /dashboard
/dashboard                → OwnerDashboard (OWNER)
/users                    → UsersPage (OWNER)
/users/create             → UserForm (OWNER)
/users/:id/edit           → UserForm (OWNER)
/categories               → CategoriesPage (OWNER)
/skus                     → SkusPage (OWNER, CASHIER, WAREHOUSE read)
/skus/create              → SkuForm (OWNER)
/skus/:id/edit            → SkuForm (OWNER)
/skus/import              → CsvImportPage (OWNER)
/goods-receipts           → GoodsReceiptsPage (WAREHOUSE, OWNER)
/goods-receipts/create    → GoodsReceiptForm (WAREHOUSE, OWNER)
/goods-receipts/:id       → GoodsReceiptDetail (WAREHOUSE, OWNER)
/goods-receipts/:id/edit  → GoodsReceiptForm (WAREHOUSE, OWNER)
/inventory                → InventoryPage (OWNER, CASHIER, WAREHOUSE)
/shifts                   → ShiftsPage (OWNER, CASHIER)
/shifts/:id               → ShiftDetailPage (OWNER, CASHIER)
/shifts/pending           → PendingApprovalsPage (OWNER)
/pos                      → POSLayout + POSScreen (CASHIER)
/pos/order/:id            → OrderDetailPage (CASHIER)
*                         → NotFoundPage
```

### 4.2 Permission Matrix

| Feature | OWNER | CASHIER | WAREHOUSE |
|---------|-------|---------|-----------|
| Auth | ✓ | ✓ | ✓ |
| Users CRUD | ✓ | ✗ | ✗ |
| Categories CRUD | ✓ | read | read |
| SKUs CRUD | ✓ | read | read |
| CSV Import | ✓ | ✗ | ✗ |
| Goods Receipts CRUD + Confirm | ✓ | ✗ | ✓ |
| Inventory (read + batches) | ✓ | ✓ | ✓ |
| Shifts Open/Close own | ✓ | ✓ | ✗ |
| Shifts Approve others | ✓ | ✗ | ✗ |
| POS (Create/Order/Pay) | ✓ | ✓ | ✗ |

### 4.3 Utility Functions (`src/utils/permissions.ts`)

```typescript
export const hasRole = (userRoles: Role[], allowedRoles: Role[]): boolean =>
  allowedRoles.some(r => userRoles.includes(r));

export const canAccess = (userRoles: Role[], requiredRoles: Role[]): boolean =>
  hasRole(userRoles, requiredRoles);

export const canWrite = (userRoles: Role[], feature: 
  'users' | 'categories' | 'skus' | 'receipts' | 'shifts_approve' | 'csv_import'
): boolean => {
  switch (feature) {
    case 'users': case 'categories': case 'skus': case 'csv_import':
      return userRoles.includes('OWNER');
    case 'receipts':
      return userRoles.includes('OWNER') || userRoles.includes('WAREHOUSE');
    case 'shifts_approve':
      return userRoles.includes('OWNER');
    default:
      return false;
  }
};
```

---

## 5. Screen Designs (Key Pages)

### Layouts
| Layout | Description |
|--------|-------------|
| `AuthLayout` | Centered card, no sidebar — Login |
| `MainLayout` | Sidebar + Topbar + Content — Owner/Warehouse |
| `POSLayout` | Full-screen, minimal header, scanner-focused — Cashier |

### Key Screens
| Screen | Route | Roles | Key Components |
|--------|-------|-------|----------------|
| Login | `/login` | Public | `LoginForm`, `Alert` |
| Owner Dashboard | `/dashboard` | OWNER | `PendingShiftsCard`, `QuickLinkGrid` |
| Users List | `/users` | OWNER | `DataTable`, `RoleBadge`, `StatusBadge` |
| User Form | `/users/create\|:id/edit` | OWNER | `UserForm`, `RoleCheckboxGroup` |
| Categories | `/categories` | OWNER | `CategoryTable`, `CategoryForm` |
| SKUs List | `/skus` | All (read) | `SkuTable`, `SkuFilters`, `SkuForm` |
| CSV Import | `/skus/import` | OWNER | `CsvImportPage`, `CsvPreviewTable` |
| Goods Receipts | `/goods-receipts` | WH, OWNER | `ReceiptTable`, `ReceiptForm`, `SkuAutocomplete` |
| Inventory | `/inventory` | All | `InventoryTable`, `BatchExpander`, `ExpiryBadge` |
| Shifts List | `/shifts` | OWNER, CASHIER | `ShiftsTable`, `VarianceBadge` |
| Shift Detail | `/shifts/:id` | OWNER, CASHIER | `ShiftDetail`, `CashReconciliationForm` |
| POS Main | `/pos` | CASHIER | `POSScreen`, `BarcodeScanner`, `CartTable`, `CashPaymentModal` |

---

## 6. Implementation Phases (Summary)

| Phase | Weeks | Focus |
|-------|-------|-------|
| 0 | 1 | Foundation: Tailwind, Radix, Router, Query, Utils |
| 1 | 1-2 | Auth & RBAC: Login, me, logout, ProtectedRoute |
| 2 | 2 | User Management (Owner) |
| 3 | 2-3 | Catalog: Categories, SKUs, CSV Import |
| 4 | 3-4 | Goods Receipts & Inventory |
| 5 | 4 | Shift Management |
| 6 | 4-5 | POS & Sales |
| 7 | 5-6 | Polish: Concurrency, Print, A11y, Tests |
| 8 | 6 | Deploy XAMPP, Docs |

---

## 7. Verification (Definition of Done)

**Per Phase:**
- [ ] `tsc --noEmit` clean
- [ ] `npm run lint` pass
- [ ] `npm run build` pass
- [ ] Manual test per `docs/DEMO.md`
- [ ] Responsive: 375px, 768px, 1024px, 1440px
- [ ] A11y: Keyboard, ARIA, contrast

> **Lưu ý quan trọng (Phase 1–6):** Tạm thời **KHÔNG chạy `npm test` (Vitest)** do xung đột môi trường Vitest 5 với Vite 8 (`Cannot read properties of undefined (reading 'config')`). Chỉ dùng `tsc --noEmit`, `npm run lint`, `npm run build` và test thủ công trên trình duyệt. Vitest sẽ bật lại từ Phase 7 trở đi khi môi trường ổn định.

**Full Demo (Phase 8):**
Run all 9 steps in `docs/DEMO.md` + backend tests (`php backend/tests/run_tests.php`)

---

## 8. Key Technical Notes

- **snake_case ↔ camelCase:** Transform in `src/api/transformers.ts` — never use snake_case in FE components
- **DateTime:** Always format with `Asia/Ho_Chi_Minh` timezone using `date-fns-tz`
- **Currency:** Integer VND in API, format with `Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })`
- **Concurrency:** POS buttons disabled during API calls; FEFO handled by backend
- **CSV Import:** 2-step preview/confirm, TTL 30min temp files in `backend/storage/imports/`
- **Shift Variance:** ≤ 50k → auto close; > 50k → PENDING_APPROVAL + owner approval

---

## 9. Dependencies (package.json — key additions)

```json
{
  "dependencies": {
    "react-router": "^7.0.0",
    "@tanstack/react-query": "^5.0.0",
    "axios": "^1.7.0",
    "zustand": "^5.0.0",
    "react-hook-form": "^7.51.0",
    "@hookform/resolvers": "^3.3.0",
    "zod": "^3.22.0",
    "date-fns": "^3.6.0",
    "date-fns-tz": "^2.0.0",
    "@zxing/browser": "^0.1.0",
    "@radix-ui/react-dialog": "^1.1.0",
    "@radix-ui/react-dropdown-menu": "^2.1.0",
    "@radix-ui/react-select": "^2.1.0",
    "@radix-ui/react-tabs": "^1.1.0",
    "@radix-ui/react-tooltip": "^1.1.0",
    "@radix-ui/react-toast": "^1.2.0",
    "@radix-ui/react-popover": "^1.1.0",
    "@radix-ui/react-avatar": "^1.1.0",
    "@radix-ui/react-label": "^2.1.0",
    "@radix-ui/react-separator": "^1.1.0",
    "@radix-ui/react-slot": "^1.1.0",
    "class-variance-authority": "^0.7.0",
    "clsx": "^2.1.0",
    "tailwind-merge": "^2.2.0",
    "lucide-react": "^0.450.0"
  },
  "devDependencies": {
    "tailwindcss": "^3.4.0",
    "postcss": "^8.4.0",
    "autoprefixer": "^10.4.0",
    "vitest": "^2.1.0",
    "@testing-library/react": "^16.0.0",
    "@testing-library/jest-dom": "^6.4.0",
    "playwright": "^1.48.0"
  }
}
```

---

> **Last Updated:** 2026-11-26  
> **Source:** `docs/API.md`, `docs/TRACEABILITY.md`, `docs/DEMO.md`, `docs/DECISIONS.md`, `backend/public/index.php`  
> **Frontend Stack:** React 19 + Vite 8 + TypeScript 7 + TailwindCSS 3 + Zustand + TanStack Query