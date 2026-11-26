# DEMO.md — Kịch bản Demo Sprint 1–2 (Chạy trên XAMPP)

Đảm bảo Apache và MySQL đang chạy trong XAMPP, đã triển khai bằng `deploy-xampp.ps1 -FreshDb`, truy cập `http://localhost/taphoa`.

---

## Bước 1 — Quản lý tài khoản & Phân quyền (`US-01`, `US-06`)
1. Đăng nhập `owner` / `Owner@123` → vào **Trang chủ Chủ cửa hàng**.
2. Vào **Tài khoản** → bấm **Thêm tài khoản**, tạo `thungan01` (vai trò Thu ngân) và `kho01` (vai trò Nhân viên kho) → thấy hộp thoại hiển thị mật khẩu tạm một lần có nút sao chép (**AC6.1**).
3. Thử tạo lại `THUNGAN01` → báo lỗi `Tên đăng nhập đã tồn tại` (**AC6.2**).
4. Bấm **Vai trò** ở dòng `thungan01`, tích thêm **Nhân viên kho** → Lưu. Đăng nhập `thungan01` (hoặc tải lại trang) sẽ thấy menu gộp cả POS, Ca làm việc, Nhập kho, Tồn kho mà không thấy Danh mục/Tài khoản (**AC6.3**, **AC1.4**).
5. Tại tài khoản `owner`, nút **Khóa** bị vô hiệu hóa (và nếu gỡ vai trò Chủ cuối cùng sẽ bị chặn `LAST_OWNER`) (**AC6.6**).

## Bước 2 — Quản lý Danh mục SKU (`US-02`)
1. Vào **Danh mục SKU** → bấm **Thêm SKU**, tạo sản phẩm mới với mã vạch hợp lệ → xuất hiện ngay trong danh sách (**AC2.1**).
2. Tạo SKU khác với cùng mã vạch `8934673100053` → báo lỗi ngay tại trường mã vạch `Mã vạch đã có trong danh mục` (**AC2.2**).
3. Tạo SKU mới để trống mã vạch → hệ thống tự gán mã nội bộ `NB000000XX` (**AC2.3**).
4. Bấm **Ngừng bán** trên một SKU → xác nhận → trạng thái đổi sang `Ngừng bán`, lịch sử đơn và tồn vẫn giữ (**AC2.4**).

## Bước 3 — Nhập danh mục từ CSV 300 dòng (`US-03`)
1. Vào **Danh mục SKU** → **Nhập từ CSV**.
2. Tải tệp `sample-data/skus_broken_header.csv` (thiếu cột `price`) → từ chối cả file và nêu rõ cột thiếu `price` (**AC3.2**).
3. Tải tệp `sample-data/skus_300.csv` → bảng xem trước hiển thị **300 dòng: 295 hợp lệ, 5 lỗi** (5 dòng lỗi đưa lên đầu, tô đỏ kèm lý do, gồm dòng trùng mã `8934673100053` đã có trong DB) (**AC3.1**, **AC3.3**).
4. Bấm **Lưu 295 dòng hợp lệ** → hoàn tất và có nút tải danh sách 5 dòng lỗi ra CSV.

## Bước 4 — Nhập kho & Kiểm tra quyền (`US-14`, `US-01`)
1. Đăng xuất, đăng nhập `warehouse` / `Warehouse@123`.
2. Gõ trực tiếp URL `http://localhost/taphoa/catalog` → hiển thị trang **Không đủ quyền** (và API trả `403 FORBIDDEN` kèm ghi `AUDIT_LOG ACCESS_DENIED`) (**AC1.2**).
3. Tại **Nhập kho**:
   - Quét mã lạ `9999999999` → báo `Mã chưa có trong danh mục` (**AC14.5**).
   - Quét `8934673100053` (Mì gói có HSD), để trống HSD rồi xác nhận → chỉ rõ trường HSD còn thiếu (**AC14.2**).
   - Chọn HSD là ngày hôm nay hoặc quá khứ → báo `Hàng đã hết hạn` (**AC14.3**).
   - Nhập số phiếu giao `PG-001`, số lượng `100`, HSD tương lai → xác nhận thành công (**AC14.1**).
   - Lập lại phiếu với số `PG-001` → báo `Đã nhập trước đó`, tồn không tăng thêm (**AC14.4**).
   - Quét `NB00000006` (Rau muống không có HSD) → không hiện ô HSD, nhập thành công (**AC14.6**).
4. Sang trang **Tồn kho** → thấy tồn khả dụng tăng ngay và hiển thị từng đợt hàng.

## Bước 5 — Bán hàng POS & Cổng ca (`US-09`, `US-07`, `US-15`)
1. Đăng xuất, đăng nhập `cashier` / `Cashier@123` → vào thẳng **POS**.
2. Chưa mở ca → hộp thoại **Mở ca** bắt buộc xuất hiện (**AC9.1**). Nhập `1.000.000đ` → xác nhận mở ca (**AC9.2**).
3. Quét / nhập mã:
   - `8934673100015` (Sữa tươi 1L demo FEFO) → thêm dòng SL 1; quét lại tăng thành 2 (**AC7.1**).
   - `0000000000` → báo `Không tìm thấy mã vạch`, giỏ không đổi (**AC7.2**).
   - `8934673100046` (Bánh quy ngừng bán) → báo `Hàng đã ngừng bán` (**AC7.4**).
   - `8934673100039` (Sữa chua hết hạn) → báo `Hết hàng còn hạn` (**AC15.4**).
   - `8934673100022` (Nước ngọt tồn 1) → thêm 1 được, bấm `+` thành 2 bị chặn báo không đủ hàng (**AC7.5**).
   - Xóa một dòng → tổng tiền tính lại ngay (**AC7.3**).

## Bước 6 — Thanh toán tiền mặt & FEFO (`US-08`, `US-15`)
1. Tạo giỏ tổng `150.000đ` (ví dụ quét `8934673100084` Gạo ST25 150.000đ hoặc 3 chai Dầu ăn `8934673100060`). Nhấn `F9`.
2. Nhập khách đưa `100.000đ` → hiện `Còn thiếu 50.000đ`, nút **Hoàn tất đơn** bị khóa (**AC8.2**).
3. Nhập `200.000đ` (hoặc bấm nút gợi ý `200.000đ`) → hiển thị tiền thối `50.000đ` cực lớn → nhấn `Enter` → hoàn tất, hiện mã tham chiếu `HD...` (**AC8.1**).
4. Bán thêm 1 hộp `8934673100015` (Sữa tươi FEFO) → nhận mã tham chiếu khác (**AC8.3**).
5. Mở **Tồn kho**, bấm mở rộng `Sữa tươi hộp 1L (demo FEFO)` → thấy **Đợt A (hết hạn sau 9 ngày)** giảm từ 5 xuống 4, **Đợt B (40 ngày)** vẫn nguyên 20 (**AC15.3**).

## Bước 7 — Chống bán âm đồng thời (`US-15` / PoC-1)
1. Mở 2 cửa sổ trình duyệt cùng đăng nhập `cashier`, cùng thêm `8934673100022` (tồn = 1) vào giỏ.
2. Nhấn thanh toán tiền mặt gần như đồng thời ở cả 2 cửa sổ → **đúng 1 đơn thành công**, đơn còn lại báo `Không đủ hàng`, tồn cuối bằng `0` (**AC15.2**).
3. Chạy kiểm thử tự động 10 tiến trình đồng thời ở Bước 9 để chứng minh ở quy mô lớn.

## Bước 8 — Đóng ca & Duyệt chênh lệch (`US-09`)
1. Bấm **Đóng ca** trên POS → thấy rõ quỹ đầu ca, tiền mặt thu trong ca, tiền QR (không vào két), tiền mặt kỳ vọng (**AC9.3**).
2. Nhập số thực đếm lệch thiếu `20.000đ` (≤ 50.000đ) → ca khóa ngay (`Đã đóng`), hiện biên bản có nút **In biên bản** (**AC9.4**).
3. Mở ca mới `1.000.000đ` rồi đóng ca với thực đếm `880.000đ` (lệch thiếu `120.000đ` > 50.000đ) → ca chuyển sang **Chờ xác nhận** (**AC9.5**).
4. Đăng nhập `owner` → ngay tại **Trang chủ** thấy thẻ **Ca chờ xác nhận** → bấm **Xác nhận**, nhập ghi chú → ca chuyển `Đã đóng` và ghi `AUDIT_LOG SHIFT_APPROVE`.

## Bước 9 — Chạy bộ kiểm thử tự động
```powershell
C:\xampp\php\php.exe backend\tests\run_tests.php
Set-Location frontend; npm.cmd test
```
