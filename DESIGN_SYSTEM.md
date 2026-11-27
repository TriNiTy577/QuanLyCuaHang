# TapHoa Design System & Retail POS UX Guidelines

> **Tài liệu chuẩn hóa UI/UX** cho hệ thống Bán lẻ & Quản lý Tạp Hóa (TapHoa).
> **Tech Stack:** React 19, Vite 8, TypeScript 7, TailwindCSS 3, Radix UI primitives.

---

## 1. Nguyên tắc Thiết kế Cốt lõi (Design Principles)

1. **Tương phản cao & Rõ ràng (High Contrast & Clarity):** Môi trường bán hàng thực tế (tạp hóa) thường có ánh sáng phức tạp, màn hình máy POS đặt tại quầy thu ngân hoặc thiết bị di động của kho. Giao diện ưu tiên độ tương phản cao, font chữ `Inter` đậm nét, dễ đọc trong tích tắc.
2. **Tối ưu tốc độ thao tác (Speed & Keyboard Shortcuts):** Thu ngân cần thao tác nhanh không cần chuột (hỗ trợ phím tắt F9 thanh toán, Enter thêm sản phẩm, Esc hủy/đóng modal).
3. **Phân quyền chặt chẽ (RBAC Visual Indicators):** Giao diện tự động ẩn/hiện hoặc disable các tính năng dựa trên 3 vai trò: `OWNER`, `CASHIER`, `WAREHOUSE`.
4. **Hệ thống 3 lớp token (Three-Layer Token Architecture):** Tách bạch giữa *Primitive* (giá trị thô), *Semantic* (ý nghĩa nghiệp vụ), và *Component* (tùy biến riêng cho từng thành phần UI).

---

## 2. Kiến trúc Design Token (`frontend/src/styles/tokens.css` / Tailwind Config)

### 2.1 Layer 1: Primitive Tokens (Màu sắc thô & Giá trị cơ bản)
```css
:root {
  /* Colors */
  --color-blue-50: #EFF6FF;
  --color-blue-500: #3B82F6;
  --color-blue-600: #2563EB;
  --color-blue-700: #1D4ED8;
  --color-blue-800: #1E40AF;

  --color-green-50: #F0FDF4;
  --color-green-600: #16A34A;
  --color-green-700: #15803D;

  --color-amber-50: #FFFBEB;
  --color-amber-500: #F59E0B;
  --color-amber-600: #D97706;

  --color-red-50: #FEF2F2;
  --color-red-600: #DC2626;
  --color-red-700: #B91C1C;

  --color-gray-50: #F9FAFB;
  --color-gray-100: #F3F4F6;
  --color-gray-200: #E5E7EB;
  --color-gray-300: #D1D5DB;
  --color-gray-500: #6B7280;
  --color-gray-700: #374151;
  --color-gray-900: #111827;

  /* Spacing (4px grid) */
  --space-1: 0.25rem;  /* 4px */
  --space-2: 0.5rem;   /* 8px */
  --space-3: 0.75rem;  /* 12px */
  --space-4: 1rem;     /* 16px */
  --space-6: 1.5rem;   /* 24px */
  --space-8: 2rem;     /* 32px */

  /* Radius */
  --radius-sm: 0.25rem;
  --radius-default: 0.5rem;
  --radius-lg: 0.75rem;
  --radius-full: 9999px;

  /* Shadows */
  --shadow-sm: 0 1px 2px rgb(0 0 0 / 0.05);
  --shadow-default: 0 1px 3px rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1);
  --shadow-lg: 0 10px 15px -3px rgb(0 0 0 / 0.1);
}
```

### 2.2 Layer 2: Semantic Tokens (Ý nghĩa ngữ cảnh)
```css
:root {
  --bg-app: var(--color-gray-50);
  --bg-surface: #FFFFFF;
  --text-main: var(--color-gray-900);
  --text-muted: var(--color-gray-500);

  --color-primary: var(--color-blue-600);
  --color-primary-hover: var(--color-blue-700);
  
  --color-success: var(--color-green-600);
  --color-warning: var(--color-amber-600);
  --color-danger: var(--color-red-600);

  --border-color: var(--color-gray-200);
  --focus-ring: var(--color-blue-500);
}
```

### 2.3 Layer 3: Component Tokens (Tùy biến thành phần)
Được cấu hình trực tiếp qua `tailwind.config.js` mở rộng (đồng bộ hoàn toàn với Primitive Tokens):
```javascript
// tailwind.config.js snippet
module.exports = {
  theme: {
    extend: {
      colors: {
        primary:   { 500: '#3B82F6', 600: '#2563EB', 700: '#1D4ED8', 800: '#1E40AF' },
        success:   { 50: '#F0FDF4', 500: '#16A34A', 600: '#16A34A', 700: '#15803D' },
        warning:   { 50: '#FFFBEB', 500: '#F59E0B', 600: '#D97706' },
        danger:    { 50: '#FEF2F2', 500: '#DC2626', 600: '#DC2626', 700: '#B91C1C' },
        surface:   { 50: '#F9FAFB', 100: '#F3F4F6', 200: '#E5E7EB' },
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      boxShadow:  { 'card': '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)' },
    }
  }
}
```

---

## 3. Quy chuẩn Thiết kế Component (shadcn/ui pattern)

### 3.1 Button
- **Variants:** `default` (Primary Blue), `secondary` (Gray), `outline` (Transparent + Border), `ghost` (Subtle), `destructive` (Red).
- **Sizes:** `sm` (32px), `default` (40px), `lg` (48px), `icon` (40x40px).
- **States:** Hover chuyển màu đậm hơn; Active scale nhẹ; Disabled mờ 50% (`cursor: not-allowed`).

### 3.2 Input & Form Controls
- **Height:** `40px` (default), `32px` (sm), `48px` (lg).
- **Validation State:** Viền đỏ `border-danger-500` kèm thông báo lỗi bằng chữ nhỏ màu đỏ bên dưới.
- **Focus:** Viền xanh `border-primary-500` kèm ring mờ `ring-2 ring-primary-500/20`.

### 3.3 Tables
- **Row Height:** `48px` (default), `40px` (compact cho màn hình POS/Danh sách kho lớn).
- **Alignment:** Chữ căn trái, Số lượng/Tiền căn phải, Trạng thái/Badge căn giữa.

---

## 4. Retail POS UX Guidelines (Đặc thù nghiệp vụ TapHoa)

### 4.1 Màn hình POS Thu ngân (`/pos`)
- **Layout:** Sử dụng `MainLayout` (Sidebar + Topbar + Content) như các trang quản trị khác, đảm bảo nhất quán UX toàn hệ thống.
- **Khu vực nội dung (Content area - `main.p-4.lg:p-6`):** Layout 2 cột thích ứng (Optimal 1280px+):
  - **Cột Trái (70%):** Khu vực tìm kiếm nhanh / Barcode Scanner input (tự focus khi mở trang), Grid danh mục / danh sách SKU bán chạy, Bảng giỏ hàng hiển thị chi tiết sản phẩm, số lượng, đơn giá, lô FEFO tự động chọn, Tóm tắt thanh toán (Subtotal, Total, Nút Tiền mặt F9 / QR).
  - **Cột Phải (30% - Collapsible trên mobile):** Panel "Thao tác nhanh" (Món thường bán, Tìm sản phẩm, Giảm giá, Xóa giỏ, Giỏ treo) và "Danh mục". Trên mobile (<1024px) panel thu gọn thành nút bật/tắt.
- **Modal Thanh toán tiền mặt (`CashPaymentModal`):**
  - Input nhập tiền khách đưa (`cash_given`).
  - Tự động tính tiền thừa (`changeAmount = cash_given - total`).
  - Phím nhanh mệnh giá tiền mặt thường dùng (10k, 20k, 50k, 100k, 200k, 500k, Khách đưa vừa đủ).
  - Nút Xác nhận thanh toán chỉ bật sáng khi `cash_given >= total`.

### 4.2 Quản lý Lô & Hạn sử dụng (FEFO Inventory Display)
- **Hiển thị Tồn kho & Lô (`InventoryTable` & Batch Expander):**
  - SKU có hạn sử dụng (`has_expiry = true`) hiển thị badge cảnh báo:
    - 🔴 **Hết hạn (Expired):** Nền đỏ, chữ trắng.
    - 🟡 **Cận date (Near Expiry):** Trong vòng `near_expiry_days` của danh mục (Nền vàng, chữ đậm).
    - 🟢 **An toàn:** Nền xanh.
  - Hệ thống tự động áp dụng cơ chế **FEFO** (First Expired, First Out) khi bán hàng qua POS.

### 4.3 Quản lý Ca làm việc & Lệch tiền (Shift & Cash Reconciliation)
- **Mở ca (`/shifts/open`):** Nhập tiền đầu ca (`opening_cash`).
- **Đóng ca (`/shifts/{id}/close`):**
  - Hiển thị tự động: Tiền mặt thu trong ca (`cash_sales`), Tiền QR (`qr_sales`), Tiền dự kiến trong két (`expectedCash = openingCash + cashSales`).
  - Thu ngân nhập số tiền thực tế đếm được trong két (`counted_cash`).
  - Hệ thống tính độ lệch (`variance = countedCash - expectedCash`).
  - **Ngưỡng kiểm soát lệch:** `|variance| <= 50,000 VND` → Tự động đóng ca (`CLOSED`). Ngược lại → Chuyển trạng thái `PENDING_APPROVAL`, yêu cầu Chủ cửa hàng (`OWNER`) duyệt qua màn hình `/shifts/pending`.

---

## 5. Phân quyền & RBAC Matrix UI

| Màn hình / Tính năng | OWNER | CASHIER | WAREHOUSE |
|----------------------|-------|---------|-----------|
| **Dashboard** (`/dashboard`) | ✓ (Toàn quyền + Duyệt ca) | ✗ | ✗ |
| **Quản lý Người dùng** (`/users`) | ✓ (CRUD) | ✗ | ✗ |
| **Danh mục & SKU** (`/skus`) | ✓ (CRUD + Import CSV) | ✓ (Chỉ xem) | ✓ (Chỉ xem) |
| **Nhập kho** (`/goods-receipts`) | ✓ (CRUD + Xác nhận) | ✗ | ✓ (CRUD + Xác nhận) |
| **Tồn kho & Lô** (`/inventory`) | ✓ | ✓ | ✓ (Xem chi tiết lô) |
| **Ca làm việc** (`/shifts`) | ✓ (Xem tất cả & Duyệt) | ✓ (Mở/Đóng ca cá nhân) | ✗ |
| **Bán hàng POS** (`/pos`) | ✓ | ✓ | ✗ |

---

## 6. Trợ năng (Accessibility & Responsiveness)
- Hỗ trợ đầy đủ điều hướng bằng bàn phím (`Tab`, `Shift+Tab`, `Enter`, `Escape`).
- ARIA labels cho các button icon và dialog.
- Responsive breakpoints chuẩn: `sm` (640px), `md` (768px), `lg` (1024px), `xl` (1280px).
file_path: frontend/DESIGN_SYSTEM.md
