> Tài liệu do nhóm gửi kèm bản test. Các kết luận và số liệu dự kiến ở đây chưa được xác nhận đầy đủ. Xem tài liệu mới ở thư mục cha.

# Báo cáo Lỗi & Chỉnh sửa sau Kiểm thử (TapHoa POS)

> Nhánh thực hiện: `feat/cache-security-qa`
> Cơ sở đối chiếu: Mã nguồn `QuanLyCuaHang` (main) và `DESIGN_SYSTEM.md`

## 1. Tổng hợp các lỗi đã phát hiện và khắc phục

| Mã lỗi | Mức độ | Phân hệ | File / Vị trí | Nguyên nhân gốc | Cách khắc phục | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **BUG-01** | Cao | Backend / Catalog | `backend/src/catalog/SkuService.php` (dòng 130–136) | Điều kiện `if` lồng nhau kiểm tra `!is_int($price)` nên giá nguyên âm (vd `{"price": -1000}`) lọt qua kiểm tra, có thể ghi vào DB. | Chuẩn hóa kiểm tra `$isValidIntPrice && (int)$rawPrice >= 0`, trả `400 VALIDATION_ERROR`. | Đã sửa |
| **BUG-02** | Trung bình | Backend / Catalog | `backend/src/catalog/CategoryService.php` (`update()`) | Hàm `update()` không kiểm tra trùng `LOWER(category_name)` như `create()`, dễ gây lỗi DB hoặc trùng tên nhóm hàng. | Bổ sung truy vấn kiểm tra trùng tên với `category_id <> ?`, trả `409 DUPLICATE_CATEGORY`. | Đã sửa |
| **BUG-03** | Cao | Frontend / UI Core | `frontend/src/components/ui/Button.tsx` (dòng 14) | Destructure `className: _className` và bỏ không truyền vào `cn(...)`, làm mất toàn bộ class tùy biến (`w-full`, `h-12`, màu, margin) trên `<Button>`. | Truyền lại `className` ở cuối `cn(...)` và tách bảng `VARIANT_CLASSES` / `SIZE_CLASSES` đúng `DESIGN_SYSTEM.md`. | Đã sửa |
| **BUG-04** | Trung bình | Frontend / UI | `frontend/tailwind.config.js` & 18 file `.tsx` | Dùng `border-border-color` (29 chỗ) và `surface-950` (4 chỗ) nhưng chưa khai báo trong `theme.extend.colors` của Tailwind. | Bổ sung `'border-color': '#E5E7EB'` và `surface.950: '#030712'` trong `tailwind.config.js`. | Đã sửa |
| **BUG-05** | Cao | Frontend / POS | `frontend/src/pages/pos/POSScreenPage.tsx` | `onClose` của `QrPaymentModal` luôn gọi `setOrder(null)` kể cả khi chưa thanh toán xong, làm mất giỏ hàng nháp. | Bỏ `setOrder(null)` khỏi `onClose` (giữ ở `onPaid`). | Đã sửa |
| **BUG-06** | Trung bình | Frontend / POS | `frontend/src/pages/pos/POSScreenPage.tsx` | Sau thanh toán chỉ invalidate `['shifts']` và `['inventory']`, bỏ sót `['skus']`, `['dashboard-summary']`, `['alerts']` gây hiển thị tồn cũ. | Gom vào hàm `invalidateAfterSale()` làm mới đủ 5 query key. | Đã sửa |
| **BUG-07** | Thấp | Frontend / POS | `frontend/src/pages/pos/POSScreenPage.tsx` | Ô tìm SKU gửi API theo từng phím gõ (không debounce); `playBeep()` tạo mới `AudioContext` mỗi lần quét; phím tắt `F9` thiếu dependency. | Thêm debounce 180ms (không ảnh hưởng quét Enter), dùng singleton `sharedAudioCtx`, bọc `handleConfirmCashPayment` bằng `useCallback`. | Đã sửa |
| **BUG-08** | Trung bình | Frontend / RBAC | `frontend/src/pages/auth/LoginForm.tsx` | `canAccessPath()` thiếu 6 route quản trị/kho (`/qr-exceptions`, `/reports`, `/audit-logs`, `/label-reprints`, `/stock-adjustments`, `/alerts`) và fallback `return true`; nút đăng nhập dùng `shadow-xs` (không hợp lệ ở Tailwind v3). | Bổ sung đủ route theo ma trận RBAC, đổi mặc định sang `false`, thay `<button>` thô bằng `<Button>`. | Đã sửa |
| **SEC-01** | Cao | Backend / CORS | `backend/public/index.php` (dòng 48–56) | `str_starts_with($origin, 'http://localhost')` cho phép domain giả mạo kiểu `http://localhost.evil.com` kèm `Credentials: true`. | Đổi sang regex chặt `SecurityHelper::isAllowedLocalOrigin()` và thêm `Vary: Origin`. | Đã sửa |
| **SEC-02** | Trung bình | Backend / Hardening | `backend/public/index.php`, `backend/src/common/` | Thiếu HTTP Security Headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) và thiếu Rate Limiter chống brute-force login. | Thêm `SecurityHelper::applyHeaders()` và `RateLimiter` (có cờ tắt `RATE_LIMIT_ENABLED=false` cho CI). | Đã sửa |
| **SEC-03** | Cao | Frontend / Cache | `MainLayout.tsx` + `QueryProvider.tsx` | `handleLogout()` không xóa React Query cache (`staleTime` 5m, `gcTime` 30m), nguy cơ lộ dữ liệu ca trước trên máy POS dùng chung. | Gọi `queryClient.clear()` khi đăng xuất; phân tầng `CACHE_TIERS` (`STATIC` 5p / `STANDARD` 1p / `REALTIME` 15s). | Đã sửa |
| **SEC-04** | Trung bình | Backend / CSV | `backend/src/report/AlertAndReportService.php` (`formatCsvWithBom`) | Xuất CSV bằng `fputcsv()` chưa lọc tiền tố công thức (`=`, `+`, `-`, `@`, `\t`, `\r`) — rủi ro CSV Formula Injection khi mở trên Excel. | Lọc chuỗi bằng `SecurityHelper::sanitizeCsvCell()` và làm sạch tên file tải về. | Đã sửa |

## 2. Chưa sửa / Đề xuất thực hiện ở vòng sau
- **Đồng bộ màu cứng còn lại:** 99 chỗ `gray-*`, 34 chỗ `amber-*`, 15 chỗ `green-*`, 9 chỗ `red-*`, 8 chỗ `blue-*` rải rác trong `BarcodeScanner.tsx`, `InventoryPage.tsx`, `CsvImportPage.tsx`, `CashPaymentModal.tsx`, `OrderHistorySidebar.tsx` (ưu tiên dọn `BarcodeScanner.tsx` và `InventoryPage.tsx`).
- **Tạo `.htaccess` ở thư mục gốc XAMPP:** Chặn truy cập trực tiếp `.env`, `.sql`, `.md`, `.log` và cấu hình `Expires` cache cho static assets (`js`, `css`, `svg`, `png`).
- **Bắt buộc cấu hình Secret ở môi trường thật:** Gỡ fallback mặc định trong `Jwt.php` và `SimulatedGatewayAdapter.php` khi `APP_ENV=production`, bật `APP_COOKIE_SECURE=true` trên HTTPS.

## 3. Kiểm tra hồi quy sau khi sửa
| Lệnh kiểm tra | Mục tiêu | Kết quả |
| :--- | :--- | :--- |
| `find backend database sample-data -name "*.php" -print0 \| xargs -0 -n1 php -l` | Kiểm tra cú pháp PHP 8.0 | `[Chờ điền]` |
| `php backend/tests/run_tests.php` | Chạy bộ test AC + PoC-1 + AC15.1 | `[Chờ điền]` |
| `cd frontend && npm test && npm run build` | Vitest + TypeScript + Vite build | `[Chờ điền]` |
| `php backend/tests/perf_and_security_test.php ...` | Kiểm thử bảo mật, cache HIT/MISS, ETag 304 | `[Chờ điền]` |
