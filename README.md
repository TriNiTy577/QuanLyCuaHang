# Hướng dẫn Cài đặt & Dùng thử — Hệ thống Quản lý Cửa hàng Tạp hóa (XAMPP)

Bản đóng gói này đã biên dịch sẵn toàn bộ giao diện (React) và API (PHP 8 + MariaDB), **không cần cài Node.js hay Java**. Bạn chỉ cần có **XAMPP**.

---

## 1. Cài đặt nhanh trong 3 bước

1. **Bật XAMPP:** Mở **XAMPP Control Panel**, bấm **Start** cho cả **Apache** và **MySQL**.
2. **Chạy cài đặt tự động:** Giải nén toàn bộ file `taphoa-xampp.zip` ra một thư mục bất kỳ, sau đó bấm đúp vào file **`CAI_DAT.bat`**.
   - Script sẽ tự động sao chép ứng dụng vào `C:\xampp\htdocs\taphoa`, tạo cơ sở dữ liệu `taphoa_pos` (19 bảng), nạp dữ liệu mẫu và tự mở trình duyệt.
3. **Truy cập ứng dụng:** Mở Chrome hoặc Edge tại địa chỉ:
   ```
   http://localhost/taphoa
   ```

*(Nếu muốn cài thủ công: sao chép thư mục `taphoa/` vào `C:\xampp\htdocs\taphoa`, sau đó mở PowerShell/CMD chạy:*
```powershell
C:\xampp\php\php.exe C:\xampp\htdocs\taphoa\database\migrate.php --fresh
C:\xampp\php\php.exe C:\xampp\htdocs\taphoa\database\seed_demo.php
```
*)*

---

## 2. Tài khoản đăng nhập mẫu (Demo)

| Vai trò | Tên đăng nhập | Mật khẩu | Chức năng chính |
|:---|:---|:---|:---|
| **Chủ cửa hàng** | `owner` | `Owner@123` | Trang chủ duyệt ca lệch quỹ, Danh mục SKU, Nhập CSV, Tài khoản & Phân quyền, Nhập kho, Tồn kho |
| **Thu ngân** | `cashier` | `Cashier@123` | Mở/đóng ca, POS bán hàng toàn màn hình, Thanh toán tiền mặt, Xem tồn kho |
| **Nhân viên kho** | `warehouse` | `Warehouse@123` | Lập & xác nhận phiếu nhập kho (có HSD), Xem tồn kho theo đợt hàng |
| **Đa vai trò** | `multi` | `Multi@123` | Kết hợp cả quyền Thu ngân + Nhân viên kho (menu tự gộp) |

---

## 3. Các kịch bản nên thử nhanh

### A. Bán hàng POS & Trừ tồn theo HSD gần nhất (FEFO)
1. Đăng nhập `cashier` / `Cashier@123` → hệ thống yêu cầu **Mở ca** (nhập quỹ đầu ca `1.000.000đ`).
2. Quét hoặc nhập mã vào ô tìm kiếm (rồi nhấn `Enter`):
   - `8934673100015` — **Sữa tươi hộp 1L (demo FEFO)** (có 2 đợt: Đợt A hết hạn sau 9 ngày tồn 5, Đợt B sau 40 ngày tồn 20). Bán 1 hộp rồi vào mục **Tồn kho** mở rộng sản phẩm này sẽ thấy Đợt A giảm trước.
   - `8934673100084` — **Gạo ST25 túi 5kg** (`150.000đ`). Bấm phím `F9` để thanh toán tiền mặt, thử nhập `100.000đ` (bị khóa nút hoàn tất), sau đó bấm gợi ý `200.000đ` → hiện tiền thối `50.000đ` và nhấn `Enter` hoàn tất.
   - `8934673100022` — **Nước ngọt lon 330ml (demo tồn 1)**: thêm quá 1 lon sẽ bị chặn chống bán âm.
   - `8934673100039` — **Sữa chua uống (demo hết hạn)**: bị chặn với thông báo *"Hết hàng còn hạn"*.
   - `8934673100046` — **Bánh quy (demo ngừng bán)**: bị chặn với thông báo *"Hàng đã ngừng bán"*.
   - `NB00000006` — **Rau muống bó (mã nội bộ)**: hàng không có mã vạch và không có HSD.
3. Bấm **Đóng ca** ở góc trên bên phải:
   - Nếu lệch `≤ 50.000đ` → ca tự khóa và có nút **In biên bản**.
   - Nếu lệch `> 50.000đ` → ca chuyển **Chờ xác nhận**; đăng nhập `owner` sẽ thấy ngay ở Trang chủ để duyệt.

### B. Nhập danh mục 300 sản phẩm từ CSV (có kiểm tra lỗi)
1. Đăng nhập `owner` / `Owner@123` → **Danh mục SKU** → **Nhập từ CSV**.
2. Thử tải `taphoa/sample-data/skus_broken_header.csv` → bị từ chối cả file vì thiếu cột `price`.
3. Tải `taphoa/sample-data/skus_300.csv` → bảng xem trước hiển thị **300 dòng: 295 hợp lệ, 5 lỗi** (5 dòng lỗi đưa lên đầu kèm lý do) → bấm **Lưu 295 dòng hợp lệ**.

### C. Lập phiếu nhập kho & Quét mã
1. Đăng nhập `warehouse` / `Warehouse@123` → **Nhập kho**.
2. Nhập số phiếu giao (ví dụ `PG-001`), quét mã hoặc tìm theo tên SKU, nhập số lượng & HSD → bấm **Xác nhận phiếu nhập**.
3. Thử nhập lại số phiếu `PG-001` → bị từ chối *"Đã nhập trước đó"*.

---

## 4. Chạy bộ kiểm thử tự động (tùy chọn)

Mở PowerShell tại `C:\xampp\htdocs\taphoa` và chạy:
```powershell
C:\xampp\php\php.exe backend\tests\run_tests.php
```
*(Chạy 35 bài kiểm thử Unit + Tích hợp trên MariaDB thật, bao gồm kịch bản 10 tiến trình đồng thời tranh chấp tồn = 1).*

---

## 5. Xử lý lỗi thường gặp

- **Lỗi không kết nối được MySQL:** Kiểm tra MySQL trong XAMPP Control Panel đã sáng màu xanh chưa; nếu bạn đặt mật khẩu `root` hoặc đổi cổng khác `3306`, sửa file `C:\xampp\htdocs\taphoa\.env` (`DB_PORT`, `DB_PASS`).
- **Trang con bị lỗi 404 (Not Found):** Đảm bảo Apache đã bật `mod_rewrite` và `AllowOverride All` cho thư mục `htdocs` trong `C:\xampp\apache\conf\httpd.conf` (mặc định XAMPP đã bật sẵn).
- **Reset lại toàn bộ dữ liệu demo về ban đầu:** Chỉ cần chạy lại `CAI_DAT.bat`.

Xem kịch bản demo chi tiết hơn trong `taphoa/docs/DEMO.md`.
