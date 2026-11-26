# Frontend Architecture & Implementation Plan
## Ứng dụng TapHoa - React + Vite + TypeScript + TailwindCSS

---

## 1. Tech Stack

### Core Framework
| Thành phần | Phiên bản | Ghi chú |
|------------|-----------|---------|
| React | 19.x | Sử dụng React Compiler (babel-plugin-react-compiler) đã cấu hình trong `vite.config.ts` |
| TypeScript | 7.x | Strict mode, path aliases `@/*` → `src/*` |
| Vite | 8.x | Dev server proxy `/api` → `http://localhost/taphoa/api/v1` |
| TailwindCSS | 3.x | **Cần cài đặt** - chưa có trong `package.json` |

### State Management & Data Fetching
| Thư viện | Mục đích |
|---------|----------|
| **Zustand** | Global state (auth, shift, UI) - đã dùng trong `authStore.ts`, `shiftStore.ts` |
| **TanStack Query (React Query)** | Server state: caching, pagination, invalidation, optimistic updates |
| **Axios** | HTTP client - đã cấu hình trong `client.ts` với interceptors cho cookie auth |

### UI Components & Utilities
| Thư viện | Mục đích |
|---------|----------|
| **Radix UI / shadcn/ui** | Accessible primitives (Dialog, Select, Table, Tabs, Toast, Tooltip, Popover) |
| **React Hook Form + Zod** | Form validation (đã có types sẵn) |
| **@zxing/browser** | Quét mã vạch qua camera (POS) |
| **date-fns** | Format datetime ISO 8601 (+07:00) |
| **clsx / tailwind-merge** | Utility classnames |

### Development Tools
| Tool | Mục đích |
|------|----------|
| **oxlint** | Linting (đã có script `npm run lint`) |
| **Vitest** | Unit/Integration tests (backend đã có 35 tests pass) |
| **Playwright** | E2E tests cho các luồng chính (login, POS, shift, inventory) |

### Cấu trúc thư mục `frontend/src/` (mở rộng)
```
src/
├── api/              # Axios client, API endpoints, error handling
├── components/       # Shared UI components (Button, Input, Table, Modal, Badge, ...)
├── features/         # Feature-based modules (auth, catalog, inventory, sales, shift, users)
│   ├── auth/
│   ├── catalog/
│   ├── inventory/
│   ├── sales/
│   ├── shift/
│   └── users/
├── hooks/            # Custom hooks (useAuth, usePermissions, useApi, useDebounce, ...)
├── layouts/          # Layout components (MainLayout, AuthLayout, POSLayout)
├── pages/            # Page components (route-level)
├── router/           # React Router config, protected routes, role guards
├── stores/           # Zustand stores (authStore, shiftStore, uiStore, ...)
├── types/            # TypeScript types (api.ts, enums.ts, domain.ts)
├── utils/            # Helpers (formatCurrency, formatDateTime, cn, permissions, ...)
└── styles/           # Tailwind entry (globals.css), design tokens
```

---

## 2. API & Type Mapping

### 2.1 Mapping Endpoint → TypeScript Interface

Dựa trên `docs/API.md` (45 endpoints) và `backend/public/index.php`, mapping đầy đủ:

#### Auth Module (`/auth`)
| Endpoint | Method | Request Type | Response Type | Hook/Service |
|----------|--------|--------------|---------------|--------------|
| `/auth/login` | POST | `LoginRequest` | `BackendUser` | `authApi.login()` |
| `/auth/logout` | POST | - | `void` | `authApi.logout()` |
| `/auth/me` | GET | - | `BackendUser` | `authApi.me()` |

#### Users Module (`/users`) - OWNER only
| Endpoint | Method | Request Type | Response Type | Hook/Service |
|----------|--------|--------------|---------------|--------------|
| `/users` | GET | - | `PaginatedResponse<User>` | `usersApi.list()` |
| `/users` | POST | `CreateUserRequest` | `User` | `usersApi.create()` |
| `/users/{id}` | PATCH | `UpdateUserRequest` | `User` | `usersApi.update()` |
| `/users/{id}/roles` | PUT | `UpdateUserRolesRequest` | `User` | `usersApi.setRoles()` |
| `/users/{id}/reset-password` | POST | `ResetPasswordRequest` | `{ temp_password: string }` | `usersApi.resetPassword()` |

#### Categories Module (`/categories`)
| Endpoint | Method | Request Type | Response Type | Hook/Service |
|----------|--------|--------------|---------------|--------------|
| `/categories` | GET | - | `Category[]` | `categoriesApi.list()` |
| `/categories` | POST | `CreateCategoryRequest` | `Category` | `categoriesApi.create()` |
| `/categories/{id}` | PATCH | `UpdateCategoryRequest` | `Category` | `categoriesApi.update()` |

#### SKUs Module (`/skus`)
| Endpoint | Method | Request Type | Response Type | Hook/Service |
|----------|--------|--------------|---------------|--------------|
| `/skus` | GET | query: `q, category_id, status, page, size` | `PaginatedResponse<Sku>` | `skusApi.list()` |
| `/skus/by-code/{code}` | GET | - | `Sku` | `skusApi.findByCode()` |
| `/skus` | POST | `CreateSkuRequest` | `Sku` | `skusApi.create()` |
| `/skus/{id}` | PATCH | `UpdateSkuRequest` | `Sku` | `skusApi.update()` |

#### CSV Import Module (`/skus/import`)
| Endpoint | Method | Request Type | Response Type | Hook/Service |
|----------|--------|--------------|---------------|--------------|
| `/skus/import/preview` | POST | `FormData` (file) | `{ import_id, total_rows, valid_count, error_count, rows[] }` | `csvImportApi.preview()` |
| `/skus/import/confirm` | POST | `{ import_id }` | `{ saved_count, skipped_count, error_rows[] }` | `csvImportApi.confirm()` |

#### Goods Receipts Module (`/goods-receipts`) - WAREHOUSE, OWNER
| Endpoint | Method | Request Type | Response Type | Hook/Service |
|----------|--------|--------------|---------------|--------------|
| `/goods-receipts` | GET | query: `page, size` | `PaginatedResponse<GoodsReceipt>` | `receiptsApi.list()` |
| `/goods-receipts/{id}` | GET | - | `GoodsReceipt` | `receiptsApi.get()` |
| `/goods-receipts` | POST | `CreateGoodsReceiptRequest` | `GoodsReceipt` | `receiptsApi.create()` |
| `/goods-receipts/{id}` | PATCH | `UpdateGoodsReceiptRequest` | `GoodsReceipt` | `receiptsApi.update()` |
| `/goods-receipts/{id}/confirm` | POST | - | `GoodsReceipt` | `receiptsApi.confirm()` |

#### Inventory Module (`/inventory`) - OWNER, CASHIER, WAREHOUSE
| Endpoint | Method | Request Type | Response Type | Hook/Service |
|----------|--------|--------------|---------------|--------------|
| `/inventory` | GET | query: `q, page, size` | `PaginatedResponse<InventoryItem>` | `inventoryApi.list()` |

#### Shifts Module (`/shifts`) - CASHIER, OWNER
| Endpoint | Method | Request Type | Response Type | Hook/Service |
|----------|--------|--------------|---------------|--------------|
| `/shifts/open` | POST | `OpenShiftRequest` | `Shift` | `shiftsApi.open()` |
| `/shifts/current` | GET | - | `Shift` | `shiftsApi.current()` |
| `/shifts` | GET | query: `status` | `Shift[]` | `shiftsApi.list()` |
| `/shifts/{id}/close` | POST | `CloseShiftRequest` | `Shift` | `shiftsApi.close()` |
| `/shifts/{id}/approve` | POST | `ApproveShiftRequest` | `Shift` | `shiftsApi.approve()` |

#### Sales Module (`/orders`) - CASHIER
| Endpoint | Method | Request Type | Response Type | Hook/Service |
|----------|--------|--------------|---------------|--------------|
| `/orders` | POST | - | `Order` | `ordersApi.create()` |
| `/orders/{id}` | GET | - | `Order` | `ordersApi.get()` |
| `/orders/{id}/items` | POST | `AddOrderItemRequest` | `Order` | `ordersApi.addItem()` |
| `/orders/{id}/items/{itemId}` | PATCH | `UpdateOrderItemRequest` | `Order` | `ordersApi.updateItem()` |
| `/orders/{id}/items/{itemId}` | DELETE | - | `Order` | `ordersApi.deleteItem()` |
| `/orders/{id}/cancel` | POST | - | `Order` | `ordersApi.cancel()` |
| `/orders/{id}/payments/cash` | POST | `CashPaymentRequest` | `Order` (with payment) | `ordersApi.payCash()` |

### 2.2 Type Alignment - Backend ↔ Frontend

**Lưu ý quan trọng:** Backend trả về `snake_case`, Frontend dùng `camelCase`. Cần transformer trong API client.

```typescript
// frontend/src/api/transformers.ts
export function transformBackendUser(backend: BackendUser): User { ... }
export function transformSku(backend: BackendSku): Sku { ... }
export function transformShift(backend: BackendShift): Shift { ... }
export function transformOrder(backend: BackendOrder): Order { ... }
export function transformInventoryItem(backend: BackendInventoryItem): InventoryItem { ... }
```

**Các trường cần mapping đặc biệt:**
| Backend | Frontend | Ghi chú |
|---------|----------|---------|
| `user_id` | `id`, `user_id` | Giữ cả 2 để tương thích |
| `sku_id` | `id` | |
| `category_id` | `categoryId` | |
| `shift_id` | `id`, `shiftId` | |
| `order_id` | `id` | |
| `opening_cash` | `openingCash` | |
| `expected_cash` | `expectedCash` | |
| `counted_cash` | `countedCash` | |
| `cash_given` | `cashGiven` | |
| `change_amount` | `changeAmount` | |
| `ref_code` | `refCode` | Mã tham chiếu đơn: `HD{yyMMdd}{order_id}` |
| `internal_code` | `internalCode` | Mã nội bộ: `NB{sku_id padded}` |
| `delivery_note_no` | `deliveryNoteNo` | |
| `has_expiry` | `hasExpiry` | boolean |
| `min_stock` | `minStock` | |
| `near_expiry_days` | `nearExpiryDays` | |
| `created_at` | `createdAt` | ISO 8601 +07:00 |
| `expiry_date` | `expiryDate` | YYYY-MM-DD |

### 2.3 Error Handling Types
```typescript
// frontend/src/types/api.ts - đã có
export interface ApiError {
  code: string;        // BAD_CREDENTIALS, DUPLICATE_BARCODE, OUT_OF_STOCK, ...
  message: string;     // Human-readable Vietnamese
  details?: Record<string, string>;
}
```

**Error codes mapping (từ `client.ts`):**
- `BAD_CREDENTIALS` → "Sai tên đăng nhập hoặc mật khẩu"
- `ACCOUNT_LOCKED` → "Tài khoản đã bị khóa"
- `UNAUTHENTICATED` → "Phiên đăng nhập hết hạn"
- `FORBIDDEN` → "Không có quyền thực hiện thao tác này"
- `DUPLICATE_BARCODE` → "Mã vạch đã tồn tại"
- `DUPLICATE_DELIVERY_NOTE` → "Số chứng từ nhập kho đã tồn tại"
- `MISSING_EXPIRY` → "Sản phẩm có hạn sử dụng phải nhập ngày hết hạn"
- `EXPIRED_STOCK` → "Sản phẩm đã hết hạn"
- `OUT_OF_STOCK` → "Không đủ hàng trong kho"
- `CASH_INSUFFICIENT` → "Tiền khách đưa chưa đủ"
- `SHIFT_NOT_OPEN` → "Chưa mở ca hoặc ca đã đóng"
- `ORDER_NOT_PAYABLE` → "Đơn hàng không thể thanh toán"
- `LAST_OWNER` → "Không thể khóa/gỡ Chủ cửa hàng cuối cùng"
- `VALIDATION_ERROR` → "Dữ liệu không hợp lệ"

---

## 3. Routing & RBAC

### 3.1 Route Structure

```typescript
// frontend/src/router/routes.tsx
const routes = [
  // Public routes
  { path: '/login', element: <LoginPage />, layout: AuthLayout },
  
  // Protected routes - require authentication
  { 
    path: '/', 
    element: <ProtectedRoute><MainLayout><Outlet /></MainLayout></ProtectedRoute>,
    children: [
      // OWNER dashboard
      { path: '', element: <Navigate to="/dashboard" replace /> },
      { path: 'dashboard', element: <OwnerDashboard />, roles: ['OWNER'] },
      
      // User Management (OWNER)
      { path: 'users', element: <UsersPage />, roles: ['OWNER'] },
      { path: 'users/create', element: <UserForm />, roles: ['OWNER'] },
      { path: 'users/:id/edit', element: <UserForm />, roles: ['OWNER'] },
      
      // Categories (OWNER)
      { path: 'categories', element: <CategoriesPage />, roles: ['OWNER'] },
      
      // SKUs / Catalog (OWNER, CASHIER, WAREHOUSE - read; OWNER write)
      { path: 'skus', element: <SkusPage />, roles: ['OWNER', 'CASHIER', 'WAREHOUSE'] },
      { path: 'skus/create', element: <SkuForm />, roles: ['OWNER'] },
      { path: 'skus/:id/edit', element: <SkuForm />, roles: ['OWNER'] },
      { path: 'skus/import', element: <CsvImportPage />, roles: ['OWNER'] },
      
      // Goods Receipts (WAREHOUSE, OWNER)
      { path: 'goods-receipts', element: <GoodsReceiptsPage />, roles: ['WAREHOUSE', 'OWNER'] },
      { path: 'goods-receipts/create', element: <GoodsReceiptForm />, roles: ['WAREHOUSE', 'OWNER'] },
      { path: 'goods-receipts/:id', element: <GoodsReceiptDetail />, roles: ['WAREHOUSE', 'OWNER'] },
      { path: 'goods-receipts/:id/edit', element: <GoodsReceiptForm />, roles: ['WAREHOUSE', 'OWNER'] },
      
      // Inventory (OWNER, CASHIER, WAREHOUSE - read only)
      { path: 'inventory', element: <InventoryPage />, roles: ['OWNER', 'CASHIER', 'WAREHOUSE'] },
      
      // Shifts
      { path: 'shifts', element: <ShiftsPage />, roles: ['OWNER', 'CASHIER'] },
      { path: 'shifts/:id', element: <ShiftDetailPage />, roles: ['OWNER', 'CASHIER'] },
      
      // POS (CASHIER) - separate layout
      { 
        path: 'pos', 
        element: <ProtectedRoute roles={['CASHIER']}><POSLayout><Outlet /></POSLayout></ProtectedRoute>,
        children: [
          { path: '', element: <POSPage /> },
          { path: 'order/:id', element: <OrderDetailPage /> },
        ]
      },
      
      // Owner: Pending shift approvals
      { path: 'shifts/pending', element: <PendingApprovalsPage />, roles: ['OWNER'] },
    ]
  },
  
  // 404
  { path: '*', element: <NotFoundPage /> }
];
```

### 3.2 RBAC Implementation

#### Permission Matrix (từ `docs/API.md`)

| Feature | OWNER | CASHIER | WAREHOUSE |
|---------|-------|---------|-----------|
| **Auth** | ✓ | ✓ | ✓ |
| **Users (CRUD)** | ✓ | ✗ | ✗ |
| **Categories (CRUD)** | ✓ | ✗ (read only) | ✗ (read only) |
| **SKUs (CRUD)** | ✓ | ✗ (read only) | ✗ (read only) |
| **CSV Import** | ✓ | ✗ | ✗ |
| **Goods Receipts (CRUD + Confirm)** | ✓ | ✗ | ✓ |
| **Inventory (Read + batches)** | ✓ | ✓ | ✓ |
| **Shifts (Open/Close own)** | ✓ | ✓ | ✗ |
| **Shifts (Approve others)** | ✓ | ✗ | ✗ |
| **POS (Create/Order/Pay)** | ✓ | ✓ | ✗ |

#### Utility Functions
```typescript
// frontend/src/utils/permissions.ts
export const hasRole = (userRoles: Role[], allowedRoles: Role[]): boolean => 
  allowedRoles.some(r => userRoles.includes(r));

export const canAccess = (userRoles: Role[], requiredRoles: Role[]): boolean => 
  hasRole(userRoles, requiredRoles);

export const canWrite = (userRoles: Role[], feature: 'users' | 'categories' | 'skus' | 'receipts' | 'shifts_approve'): boolean => {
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

#### ProtectedRoute Component
```tsx
// frontend/src/router/ProtectedRoute.tsx
interface ProtectedRouteProps {
  children: React.ReactNode;
  roles?: Role[];  // undefined = any authenticated user
}

export function ProtectedRoute({ children, roles }: ProtectedRouteProps) {
  const { isAuthenticated, roles: userRoles, isLoading } = useAuthStore();
  const location = useLocation();
  
  if (isLoading) return <PageSkeleton />;
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />;
  if (roles && !hasRole(userRoles, roles)) return <ForbiddenPage />;
  
  return <>{children}</>;
}
```

---

## 4. Thiết kế màn hình (Screen Design)

### 4.1 Layout System

| Layout | Mô tả | Sử dụng cho |
|--------|-------|-------------|
| **AuthLayout** | Centered card, no sidebar | Login |
| **MainLayout** | Sidebar + Topbar + Content | Owner/Warehouse pages |
| **POSLayout** | Full-screen, minimal header, scanner-focused | POS (Cashier) |

### 4.2 Danh sách màn hình chi tiết

#### A. Authentication
| Màn hình | Route | Mô tả | Components chính |
|----------|-------|-------|------------------|
| **Đăng nhập** | `/login` | Form username/password, hiển thị lỗi từ API | `LoginForm`, `Alert` |

#### B. Owner Dashboard & Navigation
| Màn hình | Route | Mô tả | Components chính |
|----------|-------|-------|------------------|
| **Trang chủ Chủ cửa hàng** | `/dashboard` | Thẻ "Ca chờ xác nhận" (AC9.5), quick links: Danh mục, Tài khoản, Nhập kho, Tồn kho | `StatCard`, `PendingShiftsCard`, `QuickLinkGrid` |
| **Danh sách tài khoản** | `/users` | Table: username, full_name, roles (badges), status, actions (Sửa, Vai trò, Khóa/Mở, Đặt lại MK) | `DataTable`, `UserRowActions`, `RoleBadge`, `StatusBadge` |
| **Tạo/Sửa tài khoản** | `/users/create`, `/users/:id/edit` | Form: username, password (chỉ tạo), full_name, roles (checkbox multi-select) | `UserForm`, `RoleCheckboxGroup` |
| **Phân quyền (Vai trò)** | Modal từ `/users` | Checklist 3 roles: OWNER, CASHIER, WAREHOUSE - union permissions | `RoleAssignmentModal` |
| **Đặt lại mật khẩu** | Action từ `/users` | Modal xác nhận, hiển thị mật khẩu tạm một lần có nút Copy | `ResetPasswordModal` |

#### C. Danh mục SKU (Catalog)
| Màn hình | Route | Mô tả | Components chính |
|----------|-------|-------|------------------|
| **Danh sách nhóm hàng** | `/categories` | Table: tên, min_stock_default, near_expiry_days, actions (Sửa) | `CategoryTable`, `CategoryForm` (modal) |
| **Danh sách SKU** | `/skus` | Search (q), filter category_id, status; pagination; columns: mã vạch, mã nội bộ, tên, nhóm, đơn vị, giá, HSD, tồn, trạng thái, actions | `SkuTable`, `SkuFilters`, `SkuForm` (modal) |
| **Tạo/Sửa SKU** | Modal từ `/skus` | Form: nhóm (select), tên, mã vạch (optional → auto NB...), đơn vị, giá (int ≥ 0), min_stock, có HSD (checkbox) | `SkuForm`, `BarcodeInput` |
| **Nhập từ CSV** | `/skus/import` | **2 bước**: 1) Upload file → Preview table (lỗi lên đầu, highlight đỏ), 2) Confirm → toast kết quả, nút tải file lỗi | `CsvImportPage`, `CsvPreviewTable`, `CsvErrorRow` |

#### D. Nhập kho (Goods Receipts) - Warehouse/Owner
| Màn hình | Route | Mô tả | Components chính |
|----------|-------|-------|------------------|
| **Danh sách phiếu nhập** | `/goods-receipts` | Table: số phiếu giao, trạng thái (DRAFT/CONFIRMED), ngày tạo, người tạo, actions | `ReceiptTable`, `ReceiptStatusBadge` |
| **Tạo phiếu nhập** | `/goods-receipts/create` | Header: số phiếu giao (unique), ngày nhập; Lines: quét/nhập mã → autocomplete SKU, số lượng, HSD (bắt buộc nếu SKU.hasExpiry), giá nhập | `ReceiptForm`, `ReceiptLineEditor`, `SkuAutocomplete`, `ExpiryDateInput` |
| **Chi tiết phiếu nhập** | `/goods-receipts/:id` | Read-only nếu CONFIRMED; DRAFT cho phép sửa; nút "Xác nhận nhập kho" | `ReceiptDetail`, `ReceiptLineTable`, `ConfirmReceiptButton` |
| **Sửa phiếu nhập** | `/goods-receipts/:id/edit` | Chỉ DRAFT; giống tạo nhưng pre-fill | `ReceiptForm` |

#### E. Tồn kho (Inventory) - Read-only
| Màn hình | Route | Mô tả | Components chính |
|----------|-------|-------|------------------|
| **Tồn kho** | `/inventory` | Search (q), pagination; Expandable rows: SKU → các batch (expiry_date, qty_on_hand, available_qty), highlight đỏ batch hết hạn | `InventoryTable`, `BatchExpander`, `ExpiryBadge` |

#### F. Ca làm việc (Shifts)
| Màn hình | Route | Mô tả | Components chính |
|----------|-------|-------|------------------|
| **Danh sách ca (Owner)** | `/shifts` | Filter status=PENDING_APPROVAL; Table: thu ngân, quỹ đầu, tiền mặt kỳ vọng, thực đếm, chênh lệch, trạng thái, actions (Xác nhận) | `ShiftsTable`, `VarianceBadge` |
| **Chi tiết ca / Đóng ca** | `/shifts/:id` | Hiển thị: quỹ đầu, tiền mặt thu, tiền QR, tiền mặt kỳ vọng, nhập thực đếm → tính chênh lệch, hiển thị ngưỡng 50k, nút "Đóng ca" / "Gửi duyệt" | `ShiftDetail`, `CashReconciliationForm`, `VarianceAlert` |
| **Ca chờ xác nhận (Owner)** | `/shifts/pending` | Card list: thu ngân, chênh lệch > 50k, nút "Xác nhận" → modal nhập ghi chú | `PendingApprovalCard`, `ApproveShiftModal` |

#### G. POS (Point of Sale) - Cashier
| Màn hình | Route | Mô tả | Components chính |
|----------|-------|-------|------------------|
| **Mở ca (Dialog)** | `/pos` (forced nếu chưa mở) | Modal bắt buộc: nhập quỹ đầu ca (number input, format VNĐ) | `OpenShiftDialog` |
| **Màn hình POS chính** | `/pos` | **Layout 2 cột**: <br>**Trái (70%)**: Scanner zone (camera @zxing/browser), danh sách giỏ hàng (table: STT, mã, tên, SL, giá, thành tiền), nút +/-, xóa, tổng tiền <br>**Phải (30%)**: Thông tin ca, nút Thanh toán (F9), nút Hủy đơn, lịch sử đơn gần đây | `POSScreen`, `BarcodeScanner`, `CartTable`, `CartSummary`, `OrderActions` |
| **Thanh toán tiền mặt** | Modal từ POS | Input "Khách đưa" (gợi ý: 100k, 200k, 500k), hiển thị "Tiền thối", nút "Hoàn tất" → in mã ref_code | `CashPaymentModal`, `ChangeDisplay` |
| **Chi tiết đơn hàng** | `/pos/order/:id` | Read-only: items, payments, ref_code, thời gian | `OrderDetailModal` |

### 4.3 Responsive Breakpoints (Tailwind)
| Breakpoint | Màn hình áp dụng |
|------------|------------------|
| `sm` (640px) | Mobile POS scanner |
| `md` (768px) | Tablet - sidebar collapsible |
| `lg` (1024px) | Desktop - full sidebar |
| `xl` (1280px) | Wide - POS 2-column optimal |

### 4.4 Design Tokens (Tailwind config)
```javascript
// tailwind.config.js
module.exports = {
  theme: {
    extend: {
      colors: {
        primary: { 500: '#2563EB', 600: '#1D4ED8', 700: '#1E40AF' }, // Blue
        success: { 500: '#16A34A', 600: '#15803D' }, // Green
        warning: { 500: '#F59E0B', 600: '#D97706' }, // Amber
        danger: { 500: '#DC2626', 600: '#B91C1C' }, // Red
        surface: { 50: '#F9FAFB', 100: '#F3F4F6', 200: '#E5E7EB' },
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      spacing: { '18': '4.5rem', '88': '22rem' },
      boxShadow: { 'card': '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)' },
    }
  }
}
```

---

## 5. Lộ trình thực hiện Phase-by-Phase

### Phase 0: Foundation & Setup (Tuần 1)
**Mục tiêu:** Cấu hình project, dependencies, design system, routing skeleton.

| Task | Mô tả | Deliverable |
|------|-------|-------------|
| 0.1 | Cài TailwindCSS + PostCSS + Autoprefixer; cấu hình `tailwind.config.js`, `postcss.config.js`, `globals.css` | `npm install -D tailwindcss postcss autoprefixer` + config files |
| 0.2 | Cài Radix UI primitives + class-variance-authority + clsx + tailwind-merge | `npm install @radix-ui/react-* class-variance-authority clsx tailwind-merge` |
| 0.3 | Cài React Router v7, TanStack Query, React Hook Form, Zod, date-fns, @zxing/browser | `npm install react-router @tanstack/react-query react-hook-form zod date-fns @zxing/browser` |
| 0.4 | Tạo design tokens, base components: `Button`, `Input`, `Select`, `Table`, `Modal`, `Badge`, `Alert`, `Toast`, `Tooltip`, `Avatar`, `Dropdown`, `Tabs`, `Card`, `Skeleton` | `src/components/ui/*` |
| 0.5 | Cấu hình React Router với `ProtectedRoute`, `AuthLayout`, `MainLayout`, `POSLayout` | `src/router/*` |
| 0.6 | Setup TanStack Query Provider, Axios interceptors (đã có), error boundary | `src/main.tsx`, `src/providers/*` |
| 0.7 | Viết utility: `cn()`, `formatCurrency()`, `formatDateTime()`, `permissions.ts`, `transformers.ts` | `src/utils/*` |

**Validation:** `npm run dev` chạy được, route `/login` hiển thị, protected route redirect đúng.

---

### Phase 1: Authentication & Authorization (Tuần 1-2)
**Mục tiêu:** Đăng nhập, session management, RBAC trên UI.

| Task | Mô tả | API Endpoints |
|------|-------|---------------|
| 1.1 | `LoginPage` + `LoginForm`: username/password, loading, error handling, remember me (cookie auto) | `POST /auth/login` |
| 1.2 | `useAuthStore` hoàn thiện: `fetchMe` gọi `/auth/me` khi mount, persist `isAuthenticated` | `GET /auth/me` |
| 1.3 | `Logout` action: gọi `/auth/logout`, clear store, redirect `/login` | `POST /auth/logout` |
| 1.4 | Role guards: `ProtectedRoute` check `userRoles` vs `requiredRoles`, hiển thị `ForbiddenPage` (403 UI) | - |
| 1.5 | Conditional rendering: sidebar menu items, action buttons dựa trên `canWrite()` | - |
| 1.6 | Token refresh handling (axios interceptor đã có) - test expiry 8h | - |

**Validation:** Login `owner`/`Owner@123` → dashboard; login `cashier` → POS; login `warehouse` → goods-receipts; 403 UI khi truy cập sai quyền.

---

### Phase 2: User Management (Owner) (Tuần 2)
**Mục tiêu:** CRUD tài khoản, phân quyền, khóa/mở, đặt lại MK.

| Task | Mô tả | API Endpoints |
|------|-------|---------------|
| 2.1 | `UsersPage`: DataTable với pagination, search, columns: username, full_name, roles (badges), status, actions | `GET /users` |
| 2.2 | `UserForm` (Modal): Create - username, password, full_name, roles (checkbox); Edit - full_name, roles, status | `POST /users`, `PATCH /users/{id}` |
| 2.3 | `RoleAssignmentModal`: Checklist 3 roles, validate `LAST_OWNER` (disable uncheck OWNER nếu là owner cuối) | `PUT /users/{id}/roles` |
| 2.4 | `ResetPasswordModal`: Confirm → call API → hiển thị temp password với nút Copy | `POST /users/{id}/reset-password` |
| 2.5 | Lock/Unlock: Toggle status ACTIVE/LOCKED, confirm dialog, handle `LAST_OWNER` error | `PATCH /users/{id}` |

**Validation:** Tạo `thungan01` (CASHIER) + `kho01` (WAREHOUSE); test duplicate username case-insensitive; test gộp roles; test lock last owner blocked.

---

### Phase 3: Catalog - Categories & SKUs (Tuần 2-3)
**Mục tiêu:** Quản lý nhóm hàng, SKU, mã vạch, nhập CSV.

| Task | Mô tả | API Endpoints |
|------|-------|---------------|
| 3.1 | `CategoriesPage`: Table + Modal form (tên, min_stock_default, near_expiry_days) | `GET/POST/PATCH /categories` |
| 3.2 | `SkusPage`: Search (debounce), filter category/status, pagination, columns đầy đủ | `GET /skus` |
| 3.3 | `SkuForm` (Modal): Category select, tên, mã vạch (optional), đơn vị, giá (number ≥ 0), min_stock, has_expiry checkbox | `POST/PATCH /skus` |
| 3.4 | Auto internal_code `NBxxxxxxxx` preview khi barcode rỗng | - |
| 3.5 | `CsvImportPage`: **Step 1** Upload → `POST /skus/import/preview` → hiển thị table (lỗi lên đầu, highlight đỏ, tooltip lý do) <br> **Step 2** Confirm → `POST /skus/import/confirm` → toast kết quả, nút download file lỗi | `POST /skus/import/preview`, `POST /skus/import/confirm` |
| 3.6 | Discontinue SKU: toggle status ACTIVE/DISCONTINUED, confirm dialog | `PATCH /skus/{id}` |

**Validation:** Tạo SKU có/không barcode; duplicate barcode rejected; CSV 300 rows (5 lỗi) → preview 295 valid → confirm saves 295; broken header rejected.

---

### Phase 4: Goods Receipts & Inventory (Warehouse/Owner) (Tuần 3-4)
**Mục tiêu:** Nhập kho, quản lý phiếu, tồn kho real-time với batch/HSD.

| Task | Mô tả | API Endpoints |
|------|-------|---------------|
| 4.1 | `GoodsReceiptsPage`: List phiếu, filter status, pagination | `GET /goods-receipts` |
| 4.2 | `ReceiptForm`: Header (delivery_note_no unique, received_at), Lines (SKU autocomplete, qty, expiry_date required if has_expiry, unit_price) | `POST /goods-receipts` |
| 4.3 | SKU Autocomplete: gọi `GET /skus/by-code/{code}` hoặc search `GET /skus?q=` | `GET /skus/by-code/{code}` |
| 4.4 | Validation: duplicate delivery_note_no (409), missing expiry (400), expired date (409), unknown SKU (404) | - |
| 4.5 | `ReceiptDetail`: Read-only nếu CONFIRMED; DRAFT cho phép sửa lines; nút "Xác nhận nhập kho" → `POST /goods-receipts/{id}/confirm` | `GET/PATCH /goods-receipts/{id}`, `POST /goods-receipts/{id}/confirm` |
| 4.6 | `InventoryPage`: Search, pagination, expandable rows → batches (expiry_date, qty_on_hand, available_qty), highlight expired batches (red), merge no-expiry into single batch | `GET /inventory` |
| 4.7 | Real-time update: Invalidate queries sau khi confirm receipt | TanStack Query `invalidateQueries` |

**Validation:** Tạo phiếu DRAFT → confirm → inventory tăng ngay; duplicate delivery_note blocked; missing expiry on has_expiry SKU blocked; expired date blocked; unknown SKU blocked; no-expiry SKU merges single batch.

---

### Phase 5: Shift Management (Tuần 4)
**Mục tiêu:** Mở/đóng ca, đối soát, duyệt chênh lệch.

| Task | Mô tả | API Endpoints |
|------|-------|---------------|
| 5.1 | `OpenShiftDialog` (POS): forced show nếu chưa có ca mở, input opening_cash (format VNĐ) | `POST /shifts/open` |
| 5.2 | `ShiftDetailPage` (Cashier): Hiển thị opening_cash, expected_cash (tính real-time từ orders), counted_cash input, variance, threshold 50k | `GET /shifts/current`, `POST /shifts/{id}/close` |
| 5.3 | Variance logic: ≤ 50k → auto close (CLOSED); > 50k → PENDING_APPROVAL, toast "Cần Chủ duyệt" | - |
| 5.4 | `ShiftsPage` (Owner): Filter `status=PENDING_APPROVAL`, card list với variance, nút "Xác nhận" → modal note | `GET /shifts?status=PENDING_APPROVAL`, `POST /shifts/{id}/approve` |
| 5.5 | `PendingApprovalsCard` trên Owner Dashboard: link nhanh đến `/shifts/pending` | - |

**Validation:** Chưa mở ca → không tạo đơn được; mở ca 1M → bán hàng → đóng ca lệch 20k → auto close; lệch 120k → pending → owner approve → audit log.

---

### Phase 6: POS & Sales (Cashier) (Tuần 4-5)
**Mục tiêu:** Màn hình bán hàng, quét mã, giỏ hàng, thanh toán tiền mặt, FEFO.

| Task | Mô tả | API Endpoints |
|------|-------|---------------|
| 6.1 | `POSScreen` layout: Scanner zone (camera @zxing/browser), Cart table, Summary, Actions | - |
| 6.2 | `BarcodeScanner`: @zxing/browser, fallback manual input, auto-focus, beep sound | - |
| 6.3 | Cart logic: Quét mã → `POST /orders/{id}/items` (code hoặc sku_id) → server trả toàn bộ giỏ với giá, tổng <br> Quét lại → cộng dồn quantity <br> Nút +/- → `PATCH /orders/{id}/items/{itemId}` <br> Xóa → `DELETE /orders/{id}/items/{itemId}` | `POST/PATCH/DELETE /orders/{id}/items...` |
| 6.4 | Error handling UI: `BARCODE_NOT_FOUND` (toast), `ITEM_DISCONTINUED` (toast), `EXPIRED_STOCK` (toast), `OUT_OF_STOCK` (toast, disable +) | - |
| 6.5 | `CashPaymentModal`: Input cash_given (number, gợi ý 100k/200k/500k), hiển thị change_amount lớn, nút Enter/Click "Hoàn tất" | `POST /orders/{id}/payments/cash` |
| 6.6 | Payment success: Toast với `ref_code` (HD...), clear cart, tạo order mới tự động | - |
| 6.7 | Keyboard shortcuts: F9 = thanh toán, Esc = hủy đơn, Enter = xác nhận | - |
| 6.8 | Order history sidebar: List recent orders (paid/cancelled) | `GET /orders` (cần thêm endpoint list - backend chưa có, có thể dùng shift orders) |

**Validation:** Quét mã hợp lệ thêm dòng, quét lại cộng dồn; mã không tồn tại báo lỗi; xóa dòng tính lại tổng; ngừng bán chặn; hết hạn chặn; vượt tồn chặn; thanh toán đủ/thiếu đúng; 2 đơn liên tiếp ref_code khác nhau; FEFO trừ đợt HSD gần nhất trước.

---

### Phase 7: Advanced Features & Polish (Tuần 5-6)
**Mục tiêu:** Concurrency, edge cases, UX polish, testing.

| Task | Mô tả |
|------|-------|
| 7.1 | **Concurrency handling**: POS - disable buttons during API call; optimistic UI cho cart; retry toast trên conflict |
| 7.2 | **Offline detection**: Network status banner, queue actions khi offline (optional) |
| 7.3 | **Print receipt**: `window.print()` cho biên bản đóng ca, hóa đơn (CSS print media) |
| 7.4 | **Keyboard navigation**: Full ARIA, focus management, trap focus trong modal |
| 7.5 | **Responsive**: POS trên tablet (scanner zone full width), sidebar collapsible trên md |
| 7.6 | **Loading states**: Skeleton cho tables, spinner cho actions, disabled states |
| 7.7 | **Error boundaries**: Catch React errors, log to console, friendly UI |
| 7.8 | **Unit tests**: Vitest cho utils, transformers, permissions, stores |
| 7.9 | **E2E tests**: Playwright cho luồng: login → mở ca → bán → thanh toán → đóng ca; owner approve shift; warehouse nhập kho |

---

### Phase 8: Deployment & Documentation (Tuần 6)
**Mục tiêu:** Build production, deploy XAMPP, docs.

| Task | Mô tả |
|------|-------|
| 8.1 | `npm run build` → output `dist/` → copy to `backend/public/` (Apache serve static) |
| 8.2 | Cấu hình `.htaccess` cho SPA fallback + proxy API (hoặc Vite dev proxy) |
| 8.3 | Environment variables: `.env.production` với `VITE_API_BASE_URL=/api/v1` |
| 8.4 | Documentation: README.md (setup, run dev, build, deploy), API mapping doc |
| 8.5 | Smoke test trên XAMPP production: chạy `deploy-xampp.ps1 -FreshDb` → test full demo script |

---

## 6. Verification Checklist (Definition of Done)

### Mỗi Phase phải pass:
- [ ] **TypeScript compile**: `tsc --noEmit` không lỗi
- [ ] **Lint**: `npm run lint` pass
- [ ] **Unit tests**: `npm run test` (Vitest) pass
- [ ] **Manual test**: Theo `docs/DEMO.md` các bước tương ứng
- [ ] **Responsive**: Test trên 375px, 768px, 1024px, 1440px
- [ ] **Accessibility**: Keyboard navigation, ARIA labels, color contrast

### Full Demo Validation (cuối Phase 8):
Chạy theo `docs/DEMO.md` 9 bước:
1. ✅ Quản lý tài khoản & Phân quyền (US-01, US-06)
2. ✅ Quản lý Danh mục SKU (US-02)
3. ✅ Nhập CSV 300 dòng (US-03)
4. ✅ Nhập kho & Kiểm tra quyền (US-14, US-01)
5. ✅ Bán hàng POS & Cổng ca (US-09, US-07, US-15)
6. ✅ Thanh toán tiền mặt & FEFO (US-08, US-15)
7. ✅ Chống bán âm đồng thời (US-15/PoC-1)
8. ✅ Đóng ca & Duyệt chênh lệch (US-09)
9. ✅ Chạy bộ kiểm thử tự động (`backend/tests/run_tests.php`, `npm test`)

---

## 7. Dependencies Summary (package.json additions)

```json
{
  "dependencies": {
    "react": "19.3.1",
    "react-dom": "19.3.1",
    "react-router": "^7.0.0",
    "@tanstack/react-query": "^5.0.0",
    "axios": "^1.7.0",
    "zustand": "^5.0.0",
    "react-hook-form": "^7.51.0",
    "@hookform/resolvers": "^3.3.0",
    "zod": "^3.22.0",
    "date-fns": "^3.6.0",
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

## 8. Risk & Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| Backend API chưa có endpoint `GET /orders` (list) | POS history không làm được | Dùng `GET /shifts/current` → orders trong shift, hoặc thêm endpoint nhẹ |
| CSV import file lớn (>5MB) | Timeout, memory | Chunk upload, streaming parse (backend đã handle 300 rows) |
| Camera permission denied trên POS | Không quét được mã | Fallback manual input nhập mã tay, focus auto |
| Concurrent POS tabs same cashier | Shift conflict | Backend chặn `SHIFT_ALREADY_OPEN`, UI detect và focus tab cũ |
| MariaDB timezone mismatch | Datetime sai | Backend đã set `Asia/Ho_Chi_Minh`, FE dùng `date-fns-tz` format |
| React 19 + React Compiler instability | Build errors | Test kỹ, fallback tắt compiler nếu cần |

---

## 9. File Structure Overview (Final)

```
frontend/
├── public/
├── src/
│   ├── api/
│   │   ├── client.ts           # Axios instance (đã có)
│   │   ├── endpoints.ts        # API endpoint constants
│   │   ├── transformers.ts     # snake_case ↔ camelCase
│   │   └── index.ts            # Exports
│   ├── components/
│   │   ├── ui/                 # Base components (Button, Input, Table, Modal, ...)
│   │   ├── layout/             # Sidebar, Topbar, Footer, Layouts
│   │   ├── forms/              # FormField, FormSelect, FormCheckbox...
│   │   ├── data-display/       # Badge, Avatar, StatCard, DataTable...
│   │   └── feedback/           # Toast, Alert, Skeleton, Spinner...
│   ├── features/
│   │   ├── auth/
│   │   │   ├── components/LoginForm.tsx
│   │   │   ├── hooks/useLogin.ts
│   │   │   └── api/authApi.ts
│   │   ├── users/
│   │   ├── catalog/
│   │   ├── inventory/
│   │   ├── sales/
│   │   └── shift/
│   ├── hooks/
│   │   ├── useAuth.ts
│   │   ├── usePermissions.ts
│   │   ├── useApi.ts
│   │   ├── useDebounce.ts
│   │   └── useLocalStorage.ts
│   ├── layouts/
│   │   ├── AuthLayout.tsx
│   │   ├── MainLayout.tsx
│   │   └── POSLayout.tsx
│   ├── pages/
│   │   ├── LoginPage.tsx
│   │   ├── DashboardPage.tsx
│   │   ├── UsersPage.tsx
│   │   ├── CategoriesPage.tsx
│   │   ├── SkusPage.tsx
│   │   ├── CsvImportPage.tsx
│   │   ├── GoodsReceiptsPage.tsx
│   │   ├── InventoryPage.tsx
│   │   ├── ShiftsPage.tsx
│   │   ├── POSScreen.tsx
│   │   └── NotFoundPage.tsx
│   ├── router/
│   │   ├── routes.tsx
│   │   ├── ProtectedRoute.tsx
│   │   └── index.tsx
│   ├── stores/
│   │   ├── authStore.ts        # Đã có - cần mở rộng
│   │   ├── shiftStore.ts       # Đã có - cần mở rộng
│   │   └── uiStore.ts          # Sidebar, toasts, modals
│   ├── types/
│   │   ├── api.ts              # Đã có - cần bổ sung
│   │   ├── enums.ts            # Đã có
│   │   └── domain.ts           # Domain types mở rộng
│   ├── utils/
│   │   ├── permissions.ts
│   │   ├── format.ts
│   │   ├── cn.ts
│   │   └── constants.ts
│   ├── styles/
│   │   └── globals.css         # Tailwind directives
│   ├── providers/
│   │   ├── QueryProvider.tsx
│   │   └── AuthProvider.tsx
│   ├── App.tsx
│   ├── main.tsx
│   └── vite-env.d.ts
├── index.html
├── package.json
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── vite.config.ts
├── tailwind.config.js
├── postcss.config.js
└── .env
```

---

*Document generated: 2026-11-26*  
*Based on: Backend PHP (XAMPP), docs/API.md, docs/DEMO.md, docs/TRACEABILITY.md, docs/DECISIONS.md*  
*Frontend Stack: React 19 + Vite 8 + TypeScript 7 + TailwindCSS 3 + Zustand + TanStack Query*