# PROMPT: HOÀN THIỆN BẢN VÁ SPRINT 1–2 & XÂY DỰNG SPRINT 3–5 — HỆ THỐNG QUẢN LÝ CỬA HÀNG TẠP HÓA (XAMPP)

> **Cách dùng:** Mở thư mục dự án `taphoa` (đã có nền Sprint 1–2 và `DESIGN_SYSTEM.md`) cùng file báo cáo `Đồ án tích hợp hệ thống - Nhóm 6.docx` trong công cụ lập trình AI (Antigravity, Claude Code, Cursor…). Dán toàn bộ nội dung bên dưới dòng kẻ.

---

## 1. VAI TRÒ & MỤC TIÊU

Bạn là một nhóm chuyên gia gồm 3 vai trò phối hợp:
1. **Senior Backend & System Architect** (PHP 8.0+ thuần, PDO/MariaDB 10.4 InnoDB trên XAMPP, giao dịch ACID, webhook HMAC-SHA256, idempotency, khóa đồng thời).
2. **Senior UI/UX Designer & Frontend Engineer** (React, TypeScript, Tailwind CSS, Radix UI / shadcn/ui, TanStack Query, React Hook Form + Zod, Zustand, tối ưu thao tác POS & quản trị tiếng Việt).
3. **QA Engineer** (viết test tích hợp MariaDB thật từ Acceptance Criteria, kiểm thử hồi quy PoC-1 và PoC-2).

**Mục tiêu:**
1. **Giai đoạn 0 (Vá lỗi nền):** Sửa triệt để các lỗi kỹ thuật và lệch nghiệp vụ hiện có trong bản Frontend/Backend Sprint 1–2 trước khi mở rộng.
2. **Triển khai trọn vẹn Sprint 3, Sprint 4 và Sprint 5** (toàn bộ 13 User Story còn lại: `US-10, 11, 12`, `US-16, 19, 04, 13, 18`, `US-17, 20, 21, 05, 22`) để đạt đầy đủ 22/22 story (96/96 điểm), sẵn sàng bảo vệ và nghiệm thu UAT trên **XAMPP (`http://localhost/taphoa`)**.

---

## 2. NGUỒN SỰ THẬT & HỆ THỐNG HIỆN CÓ

- **Đặc tả nghiệp vụ chính thức:** `Đồ án tích hợp hệ thống - Nhóm 6.docx` (FR-01..22, NFR-01..09, BR-01..13, Data Dictionary 19 bảng, Ma trận quyền, Quy ước API & mã lỗi, Sơ đồ AD2/AD4/SD2/SD4/Sitemap/Wireframe QR).
- **Lược đồ CSDL hiện có:** `database/migrations/V1__erd_v1.sql` **đã tạo sẵn đủ 19 bảng** gồm `qr_payment`, `webhook_event`, `price_change`, `stock_adjustment`, `stock_movement`, `audit_log` (kèm trigger append-only). Nếu cần thêm chỉ mục hoặc cột phụ, tạo file migration mới `V3__...sql`, **tuyệt đối không sửa `V1` và `V2`**.
- **Hệ thống giao diện hiện có (`DESIGN_SYSTEM.md` & `frontend/src/`):**
  - Kế thừa 100% Design System 3 lớp token đã chốt: **Primary Blue (`#2563EB`)**, Success Green (`#16A34A`), Warning Amber (`#D97706`), Danger Red (`#DC2626`), Surface Gray (`#F9FAFB`), font `Inter`, số tiền/số lượng dùng `tabular-nums` căn phải.
  - Dùng lại toàn bộ UI primitives trong `frontend/src/components/ui/` (Radix UI + shadcn/ui: `Button`, `Input`, `Dialog`, `ConfirmDialog`, `Select`, `DropdownMenu`, `Tabs`, `Table`, `Badge`, `Card`, `Toast`, `Skeleton`, `Tooltip`, `Alert`).
  - Giữ quy ước tách lớp dữ liệu: Backend trả `snake_case`, Frontend chuyển đổi sang `camelCase` tập trung tại `frontend/src/api/transformers.ts` và gọi API qua `apiClient` + React Query hooks trong `frontend/src/api/`.

---

## 3. GIAI ĐOẠN 0 — VÁ CÁC LỖI HIỆN TẠI TRƯỚC KHI LÀM SPRINT 3 (BẮT BUỘC)

Thực hiện và kiểm chứng xong các mục sau trước khi thêm tính năng mới:

1. **Tương thích chạy dưới thư mục con `/taphoa` trên XAMPP:**
   - Cấu hình `vite.config.ts` với `base: './'` (hoặc tự phát hiện `/taphoa`), `createBrowserRouter` dùng `basename` động (`window.location.pathname.startsWith('/taphoa') ? '/taphoa' : ''`), `apiClient` tự lấy `baseURL = ${basePath}/api/v1` và redirect 401 về `${basePath}/login`.
   - Cập nhật script build/deploy sao cho bản build nằm đúng ở gốc `taphoa/` (`index.html`, `assets/`, `.htaccess`).
2. **Sửa lỗi bảo mật Đăng xuất & AuthProvider:**
   - `MainLayout.tsx`: `handleLogout` **bắt buộc gọi `POST /api/v1/auth/logout`** để xóa HttpOnly cookie `taphoa_token` trên máy chủ trước khi xóa state Zustand và chuyển về `/login`.
   - `AuthProvider.tsx`: Thay `useAuthStore.getState().isLoading` bằng selector reactive `const isLoading = useAuthStore((s) => s.isLoading)`.
3. **Sửa lỗi nghiêm trọng ở POS (`POSScreenPage.tsx`):**
   - **Bỏ vòng lặp vô hạn `POST /orders` trong `useEffect`:** Chỉ tạo đơn nháp khi đã xác nhận có ca mở (hoặc khi quét sản phẩm đầu tiên).
   - **Khôi phục Cổng Mở Ca (AC9.1, AC9.2):** Gọi `GET /shifts/current` khi vào `/pos`; bỏ badge hardcode `"Ca đang mở"`; nếu chưa mở ca thì khóa thao tác POS và hiện `OpenShiftDialog`. Thêm nút **"Đóng ca"** trực tiếp trên thanh header POS.
   - **Sửa logic thanh toán tiền mặt (AC8.2):** Khi ô "Tiền khách đưa" trống, **không tự coi là đưa đủ**; chỉ bật nút xác nhận khi `cashGiven >= total` (hoặc thu ngân bấm nút "Vừa đủ"). Nút **"In hóa đơn"** mở bản in `@media print` cho hóa đơn vừa thanh toán.
   - Đổi phím tắt focus ô quét từ `F1` (trùng Help của Chrome/Edge) sang **`F2`**, giữ `F9` thanh toán và `Esc` hủy/đóng hộp thoại.
4. **Sửa lệch nghiệp vụ & phân quyền:**
   - **`backend/src/catalog/SkuService.php`:** Khóa lại không cho đổi `price` qua `PATCH /skus/{id}` (trả `400 VALIDATION_ERROR` hướng dẫn dùng `POST /skus/{id}/price-changes`); ở `SkuFormModal.tsx` khi ở chế độ Sửa, khóa ô giá (`disabled`) kèm nút lối tắt **"Đổi giá"** mở modal US-04.
   - **Phân quyền POS & Ca:** Chỉ vai trò `CASHIER` mới thấy menu `/pos` và nút "Mở ca mới" (tránh `OWNER` thuần gọi vào nhận `403`).
   - **`ShiftDetailPage.tsx`:** Thêm endpoint backend `GET /orders?shift_id={id}` (quyền `OWNER` và `CASHIER` cho ca của mình) để bảng đơn hàng trong chi tiết ca tải được dữ liệu thật thay vì lỗi `404`.
   - **`InventoryPage.tsx`:** Sửa điều kiện hết hạn thành `diffDays <= 0` (`expiry_date <= today`) khớp 100% với Backend/BR-07; lấy ngưỡng cận hạn từ `category.near_expiry_days` thay vì hardcode 30 ngày.
   - **`GoodsReceiptFormPage.tsx`:** Bỏ trường `unit_price` (theo giả định MVP không theo dõi giá vốn); tìm kiếm SKU qua API `GET /skus?q=...` thay vì tải `size=1000` (vì backend giới hạn 100/trang).
5. **Dọn sạch file rác:** Xóa `frontend/cookies.txt`, `frontend/vite.log`, `frontend/test.debug.ts`, `frontend/src/test.debug.ts`, `frontend/src/test.simple.test.ts`, `frontend/src/utils/simple.test.ts`, `frontend/vitest.fresh.config.ts`, `frontend/vitest.minimal.config.ts`, `frontend/src/pages/dev/UIPreviewPage.tsx`, `sample-data/test_5.csv`. Đảm bảo không nén `node_modules` hay `.env` thật khi đóng gói.

---

## 4. PHẠM VI TRIỂN KHAI CHI TIẾT SPRINT 3, 4, 5

### SPRINT 3 — THANH TOÁN QR ĐỘNG, ĐỐI SOÁT WEBHOOK & NGOẠI LỆ (M1)

| Story | API Backend (`/api/v1`) | Nghiệp vụ & Quy tắc bắt buộc | Giao diện UI/UX (theo Design System hiện có) |
|:---|:---|:---|:---|
| **US-10** Tạo QR động, giữ tồn, hủy | `POST /orders/{id}/payments/qr` (CASHIER)<br>`POST /payments/{id}/cancel` (CASHIER) | - Chốt `total_amount`, kiểm tra đủ tồn khả dụng (BR-01).<br>- Tạo `PAYMENT` (`QR`, `PENDING`) + `QR_PAYMENT` (`qr_content` chuẩn VietQR / chuỗi mang đúng `ref_code` và `amount`, `expires_at = now + 5 phút`), chuyển `SALES_ORDER` → `AWAITING_QR`.<br>- **Bật tạm giữ tồn thật (BR-03):** `InventoryService::getQrReservedQty($skuId)` tính tổng `order_item.quantity` của các đơn `AWAITING_QR` (chưa hết hạn) và `PENDING_REVIEW`.<br>- Cơ chế tự giải phóng đơn QR quá 5 phút (lazy cleanup trước khi tính tồn/tạo đơn/đóng ca + endpoint/hàm expire): chuyển `PAYMENT` → `EXPIRED`, `SALES_ORDER` → `CANCELLED` (nhả tồn).<br>- Hủy QR (`POST /payments/{id}/cancel`) chuyển payment → `CANCELLED`, đơn quay về `DRAFT` để khách đổi sang tiền mặt ngay. | - **Bật lại nút "QR Code"** trên `POSScreenPage` (bỏ `disabled` và nhãn "Sắp có").<br>- **Modal Thanh toán QR (`QrPaymentModal`):** khớp wireframe Báo cáo — hiển thị mã đơn `#HD...`, số tiền cực lớn (`text-3xl font-bold text-primary-600 tabular-nums`), **ảnh mã QR động thật** (render bằng `qrcode` hoặc SVG VietQR), đồng hồ đếm ngược **`05:00`** đổi màu đỏ khi `< 01:00`, banner vàng *"Đang chờ tiền về… tồn đang tạm giữ"*, tự polling `GET /orders/{id}` mỗi 1,5 giây.<br>- 2 nút: **"Hủy"** và **"Đổi sang tiền mặt"**. Khi tự đối soát thành công → hiện màn hình thành công xanh + mã giao dịch + nút In hóa đơn/Đơn mới. |
| **US-11** Đối soát webhook & Giả lập cổng TT | `POST /webhooks/payment` (Công khai, xác thực HMAC)<br>+ Module riêng `payment-simulator/` | - **Tách lớp Adapter (NFR-09):** Tạo interface `PaymentGatewayAdapter` (`verifySignature`, `parsePayload`, `buildQrContent`) và `SimulatedGatewayAdapter` để thay cổng thật không cần sửa nghiệp vụ đối soát.<br>- Kiểm tra chữ ký header `X-Webhook-Signature` bằng `hash_hmac('sha256', $rawBody, WEBHOOK_SECRET)` và `hash_equals`; sai chữ ký → trả `401 INVALID_SIGNATURE` + ghi `AUDIT_LOG` (KHÔNG lưu `WEBHOOK_EVENT`).<br>- Chống trùng (BR-04): chèn `WEBHOOK_EVENT` với `bank_txn_id UNIQUE`; nếu trùng → trả `200 OK` (`{"status":"DUPLICATE_IGNORED"}`), không trừ tồn lần 2.<br>- Nếu khớp `ref_code`, đơn đang `AWAITING_QR` chưa hết hạn, và `amount === order.total_amount`: trong **1 giao dịch ACID**, cập nhật `PAYMENT` → `SUCCESS`, `QR_PAYMENT` (`bank_txn_id`, `confirm_method='WEBHOOK'`), `WEBHOOK_EVENT.match_status='MATCHED'`, gọi `deductStockFefo`, chuyển `SALES_ORDER` → `PAID`. | - **`payment-simulator/` (Trang web mini tại `http://localhost/taphoa/payment-simulator/`):** giao diện nhỏ gọn cho buổi demo gửi webhook có ký HMAC thật tới `/api/v1/webhooks/payment` với 5 nút kịch bản 1-click:<br>  1. Thanh toán đúng số tiền<br>  2. Gửi lặp cùng `bank_txn_id` (test idempotency)<br>  3. Gửi sai số tiền (thiếu/dư)<br>  4. Gửi sau khi QR hết hạn (đến trễ)<br>  5. Gửi sai chữ ký HMAC (test 401). |
| **US-12** Xử lý ngoại lệ QR | `GET /qr-exceptions` (OWNER)<br>`POST /orders/{id}/cancel` (mở rộng cho OWNER hủy `PENDING_REVIEW`)<br>`POST /webhook-events/{id}/resolve` (OWNER) | - **Sai số tiền:** giữ `SALES_ORDER` ở `PENDING_REVIEW` (vẫn tạm giữ tồn, không trừ tồn), lưu `WEBHOOK_EVENT` `match_status='AMOUNT_MISMATCH'`.<br>- **Đến muộn / Không khớp đơn:** lưu `WEBHOOK_EVENT` `match_status='LATE'` hoặc `'UNMATCHED'`, không tự đóng đơn hay trừ tồn (BR-05).<br>- Chủ hủy đơn `PENDING_REVIEW` → `CANCELLED`, nhả tồn, ghi `AUDIT_LOG` (`QR_EXCEPTION_CANCEL`).<br>- Chủ xử lý tiền chưa khớp (`resolve` kèm `resolution_note`) → ghi `resolved_by`, `resolved_at`, `AUDIT_LOG` (`WEBHOOK_RESOLVE`). | - **Trang `/qr-exceptions` (OWNER, thêm mục Sidebar có badge số lượng chờ xử lý):** dùng `Tabs` gồm 2 tab:<br>  - Tab 1: **Đơn Chờ xử lý (`PENDING_REVIEW`)** — bảng hiển thị mã đơn, tiền đơn, tiền khách chuyển, chênh lệch, thời gian; nút **"Hủy đơn (nhả tồn)"** (có `ConfirmDialog` nhập lý do) và nút **"Xác nhận thủ công"** (liên kết US-13).<br>  - Tab 2: **Tiền về chưa khớp đơn (`LATE`/`UNMATCHED`)** — hiển thị mã GD ngân hàng, nội dung CK, số tiền, trạng thái; nút **"Đánh dấu đã xử lý"** kèm ghi chú. |

---

### SPRINT 4 — ĐIỀU CHỈNH TỒN, BÁO CÁO DOANH THU, ĐỔI GIÁ & TEM, XÁC NHẬN THỦ CÔNG, CẢNH BÁO (M2)

| Story | API Backend (`/api/v1`) | Nghiệp vụ & Quy tắc bắt buộc | Giao diện UI/UX |
|:---|:---|:---|:---|
| **US-16** Điều chỉnh tồn có duyệt | `POST /stock-adjustments` (WAREHOUSE)<br>`GET /stock-adjustments` (WAREHOUSE, OWNER)<br>`POST /stock-adjustments/{id}/approve` (OWNER)<br>`POST /stock-adjustments/{id}/reject` (OWNER) | - Kho đề xuất (`batch_id`, `qty_diff != 0`, `reason_type IN ('STOCKTAKE','EXPIRED','DAMAGED')`, `reason_note` bắt buộc) → lưu `PENDING`, **không đổi tồn** (BR-08).<br>- Chủ duyệt: trong 1 giao dịch ACID, khóa `BATCH FOR UPDATE`, kiểm tra `qty_on_hand + qty_diff >= 0` (thiếu trả `409 OUT_OF_STOCK`), cập nhật `BATCH`, ghi `STOCK_MOVEMENT` (`ADJUST`), đổi `APPROVED`, ghi `AUDIT_LOG` (`STOCK_APPROVE`).<br>- Chủ từ chối: bắt buộc `decision_note`, đổi `REJECTED`, tồn không đổi, ghi `AUDIT_LOG` (`STOCK_REJECT`). | - **Trang `/stock-adjustments` (WAREHOUSE & OWNER):**<br>  - Nút **"Đề xuất điều chỉnh"** (Kho) chọn SKU → chọn Đợt hàng (hiện rõ HSD & tồn hiện tại) → chọn loại (`Kiểm kê` / `Hủy hết hạn` / `Hàng hỏng`) → nhập chênh lệch (`+`/`−`) và lý do.<br>  - Bảng lọc theo trạng thái (`Chờ duyệt`, `Đã duyệt`, `Từ chối`). Với Chủ: hiển thị nút **"Duyệt"** (xanh) và **"Từ chối"** (đỏ, mở modal nhập lý do). |
| **US-19** Báo cáo doanh thu & Đối soát QR | `GET /reports/revenue?from=&to=&group=day\|shift` (OWNER)<br>`GET /reports/qr-reconciliation?from=&to=` (OWNER) | - Tổng doanh thu Tiền mặt + QR = tổng `SALES_ORDER` có `status='PAID'` trong kỳ (sai số = 0đ, NFR-03).<br>- Đối soát QR thống kê số lượng và tổng tiền theo nhóm: Đã khớp tự động, Xác nhận thủ công, Chờ xử lý, Tiền về chưa khớp. | - **Nâng cấp `/dashboard` (OWNER):** thay toàn bộ dấu `—` bằng số liệu thực hôm nay (Doanh thu hôm nay, Tiền mặt vs QR, Số đơn, Ca chờ duyệt, Cảnh báo kho, Ngoại lệ QR).<br>- **Trang `/reports` (OWNER):** dùng `Tabs` (Tab 1: Doanh thu theo ngày/ca có biểu đồ cột gọn gàng + bảng chi tiết; Tab 2: Đối soát thanh toán QR; Tab 3: Tồn kho & hao hụt — Sprint 5). Bộ lọc khoảng ngày (`Hôm nay`, `7 ngày`, `Tháng này`, tùy chọn). |
| **US-04** Đổi giá & Danh sách tem | `POST /skus/{id}/price-changes` (OWNER)<br>`GET /label-reprints` (OWNER, WAREHOUSE)<br>`POST /label-reprints/export` (OWNER) | - `new_price >= 0` và khác `old_price`; trong 1 giao dịch: cập nhật `SKU.price`, chèn `PRICE_CHANGE` (`label_status='PENDING'`), ghi `AUDIT_LOG` (`PRICE_CHANGE`).<br>- **Không đổi giá đơn đã tạo** (`DRAFT` đã thêm dòng / `AWAITING_QR`, BR-06).<br>- `export` đánh dấu các mục `PENDING` → `EXPORTED` (`exported_at = now`). | - Trên `SkusPage`: thêm nút **"Đổi giá"** ở mỗi dòng mở `PriceChangeModal` (hiện giá cũ → nhập giá mới, hiện chênh lệch % và nhắc sẽ thêm vào danh sách in tem).<br>- **Trang `/label-reprints` (OWNER, WAREHOUSE):** bảng danh sách tem cần in/chưa thay (SKU, giá cũ → giá mới, ngày đổi, trạng thái `Chờ in` / `Đã xuất in` / `Đã thay`). Chủ bấm **"Xuất & In tem"** mở giao diện lưới tem giá chuẩn khổ giấy in (`@media print`, có tên hàng, mã vạch/mã nội bộ, giá mới in đậm lớn). |
| **US-13** Xác nhận QR thủ công | `POST /payments/{id}/manual-confirm` (OWNER) | - Nhận `{bank_txn_id, note}`; áp dụng cho đơn `AWAITING_QR` hoặc `PENDING_REVIEW`.<br>- Kiểm tra `bank_txn_id` không trùng (`409`); trong 1 giao dịch ACID: cập nhật `PAYMENT` → `SUCCESS`, `QR_PAYMENT` (`confirm_method='MANUAL'`, `confirmed_by`), trừ tồn FEFO, đóng đơn `PAID`, ghi `AUDIT_LOG` (`QR_MANUAL_CONFIRM`). | - Modal **"Xác nhận thanh toán thủ công"** gọi trực tiếp từ trang `/qr-exceptions` hoặc chi tiết đơn: nhập mã giao dịch sao kê ngân hàng (`bank_txn_id`) và ghi chú, có bước xác nhận tránh bấm nhầm. |
| **US-18** Cảnh báo tồn thấp & Cận hạn | `GET /alerts` (WAREHOUSE, OWNER) | - Trả 2 danh sách: (1) `low_stock`: SKU `ACTIVE` có `available_qty < COALESCE(sku.min_stock, category.min_stock_default)`; (2) `near_expiry`: các đợt có `qty_on_hand > 0` và `expiry_date <= today + category.near_expiry_days` (phân loại `EXPIRED` vs `NEAR_EXPIRY`). Thời gian phản hồi < 1s (đạt G4 ≤ 1 phút). | - **Trang `/alerts` (WAREHOUSE, OWNER)** + badge số đếm đỏ/vàng trên Sidebar:<br>  - 2 tab: **"Tồn dưới ngưỡng"** (hiện tồn khả dụng / ngưỡng tối thiểu, gợi ý nhập thêm, nút tạo nhanh phiếu nhập) và **"Hàng cận hạn / Hết hạn"** (nút đề xuất hủy hàng hết hạn liên kết sang US-16). |

---

### SPRINT 5 — LỊCH SỬ TỒN, BÁO CÁO HAO HỤT, NHẬT KÝ, XÁC NHẬN TEM, XUẤT CSV (M3)

| Story | API Backend (`/api/v1`) | Nghiệp vụ & Quy tắc bắt buộc | Giao diện UI/UX |
|:---|:---|:---|:---|
| **US-17** Lịch sử biến động tồn | `GET /skus/{id}/stock-movements` (WAREHOUSE, OWNER) | - Trả lịch sử `STOCK_MOVEMENT` của SKU (lọc theo đợt/thời gian): loại (`RECEIPT`/`SALE`/`ADJUST`), `qty_change`, tồn lũy kế, người thực hiện, mã chứng từ (`delivery_note_no` / `ref_code` / `adjustment_id`). Đảm bảo tổng biến động = tồn hiện tại. | - Nút **"Lịch sử"** trên mỗi dòng của `InventoryPage` mở Drawer/Modal hiển thị dòng thời gian biến động (màu xanh dương/lá cho nhập `+`, xám cho bán `−`, cam cho điều chỉnh). |
| **US-20** Báo cáo tồn kho & hao hụt | `GET /reports/inventory?from=&to=` (OWNER) | - Thống kê tồn hiện tại (còn hạn, cận hạn, hết hạn) và **hao hụt trong kỳ** = tổng `|qty_diff|` các `STOCK_ADJUSTMENT` đã `APPROVED` có `qty_diff < 0` phân theo `STOCKTAKE`, `EXPIRED`, `DAMAGED`. | - Tab 3 trên trang **`/reports`**: thẻ KPI tổng SKU, tổng tồn khả dụng, tổng SL hao hụt theo từng nguyên nhân + bảng chi tiết SKU hao hụt cao nhất. |
| **US-21** Nhật ký thao tác | `GET /audit-logs?user_id=&action=&from=&to=&page=&size=` (OWNER) | - Chỉ đọc (bảng `audit_log` đã có trigger chặn `UPDATE`/`DELETE`), phân trang chuẩn `{"items":[...],"total":N}`. | - **Trang `/audit-logs` (OWNER):** bộ lọc người dùng, loại thao tác (`PRICE_CHANGE`, `STOCK_APPROVE`, `QR_MANUAL_CONFIRM`, `SHIFT_APPROVE`, `ROLE_CHANGE`, `ACCESS_DENIED`…), khoảng thời gian. Bấm vào dòng mở modal xem rõ **Giá trị cũ ↔ Giá trị mới** (JSON format đẹp). |
| **US-05** Xác nhận đã thay tem | `POST /label-reprints/{id}/confirm` (WAREHOUSE) | - Chuyển `PRICE_CHANGE.label_status` từ `PENDING`/`EXPORTED` → `CONFIRMED`, ghi `confirmed_by`, `confirmed_at`. Theo BR-13: SKU chỉ rời danh sách "Tem chưa thay" khi đã `CONFIRMED`. | - Trên `/label-reprints`: Nhân viên kho thấy nút **"Đã thay tem"** (kèm xác nhận nhanh) trên từng dòng chưa xác nhận; lọc tab "Chưa thay" / "Đã thay". |
| **US-22** Xuất báo cáo CSV | Thêm `?format=csv` cho 3 API `/reports/revenue`, `/reports/qr-reconciliation`, `/reports/inventory` (OWNER) | - Trả `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="..."`, **bắt buộc có UTF-8 BOM (`\xEF\xBB\xBF`)** để mở bằng Excel tiếng Việt không lỗi font. | - Nút **"Xuất CSV"** trên cả 3 tab của trang `/reports` tải file trực tiếp về máy. |

---

## 5. CẬP NHẬT ĐIỀU HƯỚNG (SIDEBAR RBAC MATRIX)

Cập nhật `MainLayout.tsx` và `routes.tsx` theo đúng hợp vai trò (một người giữ nhiều vai trò thấy menu gộp):

| Mục menu | Route | OWNER | CASHIER | WAREHOUSE |
|:---|:---|:---:|:---:|:---:|
| Bảng điều khiển | `/dashboard` | ✓ | ✗ | ✗ |
| Bán hàng (POS) | `/pos` | ✗ | ✓ | ✗ |
| Ca làm việc | `/shifts` | ✓ | ✓ | ✗ |
| Ngoại lệ QR *(badge)* | `/qr-exceptions` | ✓ | ✗ | ✗ |
| Danh mục & SKU | `/skus`, `/categories` | ✓ | ✓ *(chỉ xem)* | ✓ *(chỉ xem)* |
| Tem cần in / thay *(badge)* | `/label-reprints` | ✓ *(xuất in)* | ✗ | ✓ *(xác nhận thay)* |
| Nhập kho | `/goods-receipts` | ✓ | ✗ | ✓ |
| Tồn kho & Biến động | `/inventory` | ✓ | ✓ *(chỉ xem)* | ✓ |
| Điều chỉnh tồn *(badge)* | `/stock-adjustments` | ✓ *(duyệt)* | ✗ | ✓ *(đề xuất)* |
| Cảnh báo kho *(badge)* | `/alerts` | ✓ | ✗ | ✓ |
| Báo cáo | `/reports` | ✓ | ✗ | ✗ |
| Nhật ký thao tác | `/audit-logs` | ✓ | ✗ | ✗ |
| Tài khoản | `/users` | ✓ | ✗ | ✗ |

---

## 6. YÊU CẦU KIỂM THỬ & BÀN GIAO (DEFINITION OF DONE)

1. **Mở rộng `backend/tests/run_tests.php` chạy trên MariaDB thật (từ `--fresh`):**
   - Giữ 35/35 test Sprint 1–2 xanh.
   - Bổ sung bộ **PoC-2 hồi quy** cho Sprint 3:
     - Webhook chữ ký sai → `401 INVALID_SIGNATURE`, ghi `AUDIT_LOG`, không lưu `WEBHOOK_EVENT`.
     - Webhook hợp lệ → trừ tồn FEFO, đóng đơn `PAID`, nhả tạm giữ, thời gian xử lý ≤ 3s.
     - Webhook gửi lặp cùng `bank_txn_id` → `200`, tồn chỉ trừ **đúng 1 lần**.
     - Webhook sai số tiền → đơn `PENDING_REVIEW`, không trừ tồn, tồn vẫn đang được tạm giữ; Chủ hủy đơn → nhả tồn.
     - Webhook đến trễ sau 5 phút → `WEBHOOK_EVENT.match_status = 'LATE'`, không tự đóng đơn.
     - **Tranh chấp QR + Tiền mặt trên SKU tồn 1 (PoC-1 mở rộng):** Đơn A tạo QR tạm giữ 1 đơn vị cuối → Đơn B cố thêm/mua tiền mặt bị từ chối `409 OUT_OF_STOCK`.
   - Bổ sung test tích hợp cho toàn bộ Sprint 4 & 5: đổi giá 20 SKU mẫu kiểm chứng 100% lên danh sách tem & đơn cũ giữ giá cũ (G5), điều chỉnh tồn chờ duyệt không đổi tồn → duyệt cập nhật tồn & ghi nhật ký, cảnh báo tồn thấp & cận hạn (G4), báo cáo doanh thu khớp 100% tổng đơn `PAID`, xuất CSV có BOM UTF-8, xác nhận thay tem, lọc nhật ký.
2. **Frontend test (Vitest) & Build:** `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build` đều 0 lỗi.
3. **Cập nhật tài liệu & Đóng gói XAMPP:**
   - Cập nhật `docs/API.md`, `docs/TRACEABILITY.md`, `docs/DECISIONS.md`, `docs/DEMO.md` (bổ sung kịch bản demo Sprint 3–5 kèm `payment-simulator`).
   - Chạy `deploy-xampp.ps1 -FreshDb` và kiểm tra trực tiếp trên `http://localhost/taphoa`.
   - Đóng gói lại `taphoa-xampp.zip` gọn nhẹ (không kèm `node_modules`, không kèm file debug/log).

Hãy thực hiện lần lượt theo thứ tự: **Giai đoạn 0 (Vá lỗi) → Sprint 3 → Sprint 4 → Sprint 5 → Kiểm thử tổng thể & Đóng gói XAMPP**, báo cáo kết quả test thật sau mỗi giai đoạn.
