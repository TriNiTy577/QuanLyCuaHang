# DEMO.md — Kịch bản Demo Đầy đủ Sprint 1–5 (Chạy trên XAMPP)

Đảm bảo Apache và MySQL đang chạy trong XAMPP, đã triển khai bằng `deploy-xampp.ps1 -FreshDb`, truy cập:
- **Ứng dụng chính:** `http://localhost/taphoa`
- **Cổng giả lập Webhook QR (PoC-2):** `http://localhost/taphoa/payment-simulator/`

---

## Phần A — Sprint 1–2 (Nền tảng, Nhập kho, Bán hàng tiền mặt, FEFO, Ca)

### Bước 1 — Quản lý tài khoản & Phân quyền (`US-01`, `US-06`)
1. Đăng nhập `owner` / `Owner@123` → vào **Trang chủ Chủ cửa hàng**.
2. Vào **Tài khoản** → bấm **Thêm tài khoản**, tạo `thungan01` (vai trò Thu ngân) và `kho01` (vai trò Nhân viên kho) → thấy hộp thoại hiển thị mật khẩu tạm một lần có nút sao chép (**AC6.1**).
3. Thử tạo lại `THUNGAN01` → báo lỗi `Tên đăng nhập đã tồn tại` (**AC6.2**).
4. Bấm **Vai trò** ở dòng `thungan01`, tích thêm **Nhân viên kho** → Lưu. Đăng nhập `thungan01` sẽ thấy menu gộp cả POS, Ca làm việc, Nhập kho, Tồn kho mà không thấy Danh mục/Tài khoản (**AC6.3**, **AC1.4**).
5. Tại tài khoản `owner`, nút **Khóa** bị vô hiệu hóa (và gỡ vai trò Chủ cuối cùng bị chặn `LAST_OWNER`) (**AC6.6**).

### Bước 2 — Quản lý Danh mục SKU & Nhập CSV 300 dòng (`US-02`, `US-03`)
1. Vào **Danh mục SKU** → tạo SKU có mã vạch, tạo SKU trùng mã vạch (bị chặn), tạo SKU không mã vạch (tự gán `NB...`), và ngừng bán 1 SKU.
2. Bấm **Nhập từ CSV**:
   - Tải `sample-data/skus_broken_header.csv` → từ chối cả file, nêu rõ thiếu cột `price`.
   - Tải `sample-data/skus_300.csv` → xem trước **300 dòng: 295 hợp lệ, 5 lỗi** → bấm **Lưu 295 dòng hợp lệ**.

### Bước 3 — Nhập kho & Kiểm tra quyền (`US-14`, `US-01`)
1. Đăng xuất, đăng nhập `warehouse` / `Warehouse@123`.
2. Gõ trực tiếp `http://localhost/taphoa/users` → bị chặn quyền (**AC1.2**).
3. Tại **Nhập kho**: thử mã lạ `9999999999`, thiếu HSD cho hàng có hạn, HSD quá khứ, nhập phiếu `PG-001` thành công, nhập trùng `PG-001` bị chặn, nhập hàng không HSD (`NB00000006`).

### Bước 4 — Bán hàng POS, Tiền mặt, FEFO & Đóng ca (`US-07`, `US-08`, `US-09`, `US-15`)
1. Đăng xuất, đăng nhập `cashier` / `Cashier@123` → hộp thoại **Mở ca** bắt buộc → nhập `1.000.000đ`.
2. Quét `8934673100015` (Sữa tươi FEFO), `8934673100084` (Gạo ST25 150.000đ) → nhấn `F9` → thử nhập `100.000đ` (báo thiếu), nhập `200.000đ` (thối `50.000đ`) → hoàn tất & in hóa đơn.
3. Mở **Tồn kho** kiểm tra đợt HSD gần nhất giảm trước (**FEFO**).
4. Đóng ca lệch ≤ 50.000đ (tự khóa) và đóng ca lệch > 50.000đ (chờ Chủ duyệt tại **Ca làm việc**).

---

## Phần B — Sprint 3 (Thanh toán QR động, Webhook HMAC PoC-2 & Ngoại lệ QR)

### Bước 5 — Thanh toán QR thành công qua `payment-simulator/` (`US-10`, `US-11`)
1. Ở tài khoản `cashier` (đã mở ca), thêm 1 sản phẩm vào giỏ trên **POS** → bấm **Thanh toán QR**.
2. Hộp thoại hiện **mã QR thật** (VietQR), số tiền, mã đơn (`HD...`), đồng hồ đếm ngược **05:00** và nút **Mở cổng giả lập Webhook**.
3. Mở tab `http://localhost/taphoa/payment-simulator/`, nhập đúng **Mã đơn** & **Số tiền**:
   - Bấm thử **Kịch bản 3: Sai chữ ký HMAC** → máy chủ trả `401 INVALID_SIGNATURE`, đơn vẫn ở trạng thái chờ.
   - Bấm **Kịch bản 1: Thanh toán thành công (khớp số tiền)** → trong vòng 1–2 giây, hộp thoại QR trên POS tự phát hiện đơn đã `PAID`, phát tiếng bíp, trừ tồn FEFO và cho in hóa đơn!
   - Bấm lại **Kịch bản 2: Gửi trùng Webhook (Idempotency)** với cùng mã giao dịch ngân hàng → máy chủ phản hồi `DUPLICATE`, tồn kho không bị trừ lần 2.

### Bước 6 — Ngoại lệ QR & Xác nhận thủ công (`US-12`, `US-13`)
1. Trên **POS**, tạo đơn QR mới → sang `payment-simulator/` bấm **Kịch bản 4: Sai số tiền** → đơn chuyển sang `PENDING_REVIEW` (vẫn giữ tồn, chưa trừ kho).
2. Thử gửi **Kịch bản 5: Webhook trễ / sai mã đơn** → hệ thống ghi nhận vào bảng `WEBHOOK_EVENT` (`UNMATCHED`/`LATE`).
3. Đăng nhập `owner` → badge đỏ trên mục **Ngoại lệ QR** hiện số lượng cần xử lý:
   - Với đơn `PENDING_REVIEW` / `AWAITING_QR`: bấm **Xác nhận thủ công** (nhập mã giao dịch ngân hàng `FT...`) → đơn hoàn tất + trừ tồn FEFO (**US-13**), HOẶC bấm **Hủy đơn** kèm lý do → giải phóng tồn ngay (**US-12**).
   - Với sự kiện `LATE`/`UNMATCHED`: bấm **Đánh dấu đã xử lý** kèm ghi chú đối soát.

---

## Phần C — Sprint 4 & Sprint 5 (Điều chỉnh tồn, Đổi giá & Tem, Cảnh báo, Thẻ kho, Báo cáo & CSV, Nhật ký)

### Bước 7 — Điều chỉnh tồn kho & Thẻ kho (`US-16`, `US-17`)
1. Đăng nhập `warehouse` → vào **Điều chỉnh tồn** → bấm **Đề xuất điều chỉnh**, chọn 1 đợt hàng, nhập số lượng âm (VD `-2`), loại lý do `Hư hỏng` và ghi chú → trạng thái `Chờ duyệt` (tồn chưa thay đổi).
2. Đăng nhập `owner` → vào **Điều chỉnh tồn** → bấm **Duyệt** → tồn kho giảm ngay và ghi bút toán `ADJUST`.
3. Vào **Tồn kho** → bấm nút **Lịch sử (Thẻ kho)** trên SKU vừa thao tác → xem toàn bộ chuỗi `RECEIPT`, `SALE`, `ADJUST` kèm tồn sau mỗi dòng (**US-17**).

### Bước 8 — Đổi giá bán & Quy trình in/thay tem kệ (`US-04`, `US-05`)
1. Đăng nhập `owner` → vào **Danh mục SKU** → bấm nút **Đổi giá** trên một SKU → nhập giá mới & lý do → lưu (đơn cũ vẫn giữ nguyên giá cũ).
2. Vào **Tem giá cần in** → bấm **Xuất & In tem** → trình duyệt mở giao diện in 3 cột tối ưu cho giấy in tem; trạng thái chuyển sang `Đã xuất in`.
3. Đăng nhập `warehouse` → vào **Tem giá cần in** → bấm **Xác nhận đã thay tem** → trạng thái chuyển `Đã thay tem`, badge giảm về 0 (**US-05**).

### Bước 9 — Cảnh báo, Dashboard, Báo cáo + Xuất CSV & Nhật ký (`US-18`, `US-19`, `US-20`, `US-21`, `US-22`)
1. Vào **Cảnh báo** (`owner` hoặc `warehouse`): xem 2 tab **Tồn kho thấp** và **Hàng sắp hết hạn / đã hết hạn**.
2. Tại **Trang chủ (`owner`)**: kiểm tra KPI doanh thu hôm nay (Tiền mặt + QR), số đơn, và các thẻ cảnh báo điều hướng nhanh.
3. Vào **Báo cáo**: xem đủ 3 tab **Doanh thu (theo ngày/ca)**, **Đối soát QR**, **Tồn kho & Hao hụt** → bấm **Xuất CSV** ở từng tab (mở bằng Microsoft Excel hiển thị đúng tiếng Việt nhờ UTF-8 BOM).
4. Vào **Nhật ký hoạt động** (`owner`): lọc theo hành động (VD `PRICE_CHANGE`, `QR_MANUAL_CONFIRM`, `STOCK_ADJUST_APPROVE`, `ACCESS_DENIED`), bấm **Chi tiết** để xem so sánh JSON Trước / Sau (**US-21**).

---

## Kiểm thử tự động toàn hệ thống
```powershell
C:\xampp\php\php.exe backend\tests\run_tests.php
Set-Location frontend; npm.cmd test
```
