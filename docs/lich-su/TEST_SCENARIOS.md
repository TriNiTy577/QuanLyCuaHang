> Tài liệu do nhóm gửi kèm bản test. Các kết luận và số liệu dự kiến ở đây chưa được xác nhận đầy đủ. Xem tài liệu mới ở thư mục cha.

# Kịch bản Kiểm thử Hệ thống TapHoa POS

> Bao phủ chức năng nghiệp vụ (tham chiếu `backend/tests/run_tests.php`), cache FE/BE, hiệu năng và bảo mật.
> Trạng thái ghi nhận sau khi thực thi trên XAMPP / GitHub Actions CI.

## 1. Xác thực, Phân quyền & Quản lý Người dùng (US-01, US-06)

| Mã TC | Tên kịch bản | Tiền điều kiện | Các bước chính | Kết quả mong đợi | Thực tế / Ghi chú | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-AUTH-01 | Tạo tài khoản CASHIER | Đăng nhập `OWNER` | `POST /users` với role `CASHIER` | Trả `201`, có `temporary_password`, mật khẩu được băm bcrypt | Ánh xạ `AC6_1` | `[ ]` |
| TC-AUTH-02 | Trùng username không phân biệt hoa/thường | Đã có `cashier1` | `POST /users` với `CASHIER1` | Trả `409 DUPLICATE_USERNAME` | Ánh xạ `AC6_2` | `[ ]` |
| TC-AUTH-03 | Sai mật khẩu | Tài khoản `ACTIVE` | `POST /auth/login` sai pass | Trả `401 BAD_CREDENTIALS`, ghi `LOGIN_FAILED` vào `audit_log` | Ánh xạ `AC1_3` | `[ ]` |
| TC-AUTH-04 | Nhân viên gọi API chỉ dành cho OWNER | Cookie `CASHIER` | Gọi `GET /users` hoặc `POST /categories` | Trả `403 FORBIDDEN`, ghi `ACCESS_DENIED` | Ánh xạ `AC1_1`, `AC1_2` | `[ ]` |
| TC-AUTH-05 | Khóa tài khoản đang đăng nhập | Cookie hợp lệ | `OWNER` khóa user → user gọi API tiếp | Bị chặn ngay (`403 ACCOUNT_LOCKED`), giữ lịch sử | Ánh xạ `AC6_4` | `[ ]` |
| TC-AUTH-06 | Không cho khóa/gỡ quyền OWNER cuối | Chỉ còn 1 `OWNER` | Khóa hoặc đổi role chính `OWNER` | Bị từ chối | Ánh xạ `AC6_6` | `[ ]` |
| TC-AUTH-07 | Reset mật khẩu | User tồn tại | `POST /users/{id}/reset-password` | Mật khẩu cũ không đăng nhập được nữa | Ánh xạ `AC6_5` | `[ ]` |
| TC-AUTH-08 | Đăng xuất xóa sạch cache FE | Đang đăng nhập | Bấm Đăng xuất → mở lại bằng user khác | Không còn dữ liệu cũ trong React Query cache | Test thủ công SEC-03 | `[ ]` |
| TC-AUTH-09 | Redirect sau đăng nhập đúng quyền | Stale state `/reports` | Đăng nhập bằng `CASHIER` | Chuyển về `/pos`, không đẩy vào `/reports` | Test sửa BUG-08 | `[ ]` |

## 2. Danh mục, SKU, CSV Import & Nhập kho (US-02, US-03, US-04, US-05, US-14)

| Mã TC | Tên kịch bản | Tiền điều kiện | Các bước chính | Kết quả mong đợi | Thực tế / Ghi chú | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-CAT-01 | Sửa nhóm hàng trùng tên | Có nhóm A và B | `PATCH /categories/{B}` thành tên A | Trả `409 DUPLICATE_CATEGORY` | Test sửa BUG-02 | `[ ]` |
| TC-SKU-01 | Tạo SKU & tra mã vạch | Có danh mục | `POST /skus` → `GET /skus/by-code/{code}` | Trả `201` và tìm đúng SKU | Ánh xạ `AC2_1` | `[ ]` |
| TC-SKU-02 | Tạo SKU giá âm | Đăng nhập `OWNER` | `POST /skus` với `price: -500` | Trả `400 VALIDATION_ERROR` | Test sửa BUG-01 | `[ ]` |
| TC-SKU-03 | Trùng mã vạch / không mã vạch | Đã có SKU | Tạo trùng barcode / tạo barcode rỗng | Trùng trả `409`; rỗng tự sinh `NB000000XX` | Ánh xạ `AC2_2`, `AC2_3` | `[ ]` |
| TC-CSV-01 | Import 300 dòng (5 dòng lỗi) | File `skus_300.csv` | Preview → Confirm | Lưu đúng 295 dòng hợp lệ, bỏ qua 5 lỗi | Ánh xạ `AC3_1`, `AC3_3` | `[ ]` |
| TC-CSV-02 | Import sai header | `skus_broken_header.csv` | `POST /skus/import/preview` | Trả `400 CSV_MISSING_COLUMN` | Ánh xạ `AC3_2` | `[ ]` |
| TC-GR-01 | Nhập hàng có HSD thiếu ngày / quá hạn | SKU `has_expiry=true` | Tạo phiếu nhập thiếu HSD / HSD quá khứ | Thiếu trả `400`; quá hạn trả `409` | Ánh xạ `AC14_2`, `AC14_3` | `[ ]` |
| TC-GR-02 | Trùng số phiếu giao / SKU lạ / gộp lô | `WAREHOUSE` | Gửi phiếu nhập tương ứng | Trả lỗi đúng mã; SKU không HSD gộp 1 lô | Ánh xạ `AC14_4–14_6` | `[ ]` |

## 3. Ca làm việc, Bán hàng POS, FEFO & Thanh toán QR (US-07 → US-15)

| Mã TC | Tên kịch bản | Tiền điều kiện | Các bước chính | Kết quả mong đợi | Thực tế / Ghi chú | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-POS-01 | Tạo đơn khi chưa mở ca | `CASHIER` chưa mở ca | `POST /orders` | Bị từ chối; UI hiện dialog mở ca bắt buộc | Ánh xạ `AC9_1`, `AC9_2` | `[ ]` |
| TC-POS-02 | Thanh toán tiền mặt & mã đơn duy nhất | Đang có ca mở | Quét hàng → Nhập tiền → `F9` | Đơn `PAID`, mã `HD...` duy nhất, trừ tồn FEFO, làm mới số tồn ở dropdown | Ánh xạ `AC8_1–8_3` & BUG-06 | `[ ]` |
| TC-POS-03 | Đóng hộp thoại QR khi chưa trả tiền | Đang có đơn nháp + modal QR | Bấm đóng modal QR (chưa thanh toán) | Giỏ hàng vẫn còn nguyên, không bị xóa trắng | Test sửa BUG-05 | `[ ]` |
| TC-POS-04 | Không bán hàng chỉ còn lô hết hạn | Chỉ có lô `expiry_date <= hôm nay` | Thêm vào đơn / thanh toán | Bị chặn bán | Ánh xạ `AC15_4` | `[ ]` |
| TC-POS-05 | 10 luồng tranh mua tồn cuối = 1 (PoC-1) | SKU tồn 1 | Chạy `concurrent_worker.php` 10 luồng | Đúng 1 luồng thành công, 9 luồng `OUT_OF_STOCK`, không âm kho | Ánh xạ PoC-1 | `[ ]` |
| TC-POS-06 | Đóng ca lệch trong/ngoài ngưỡng 50.000đ | Ca có phát sinh | Đóng ca lệch `<= 50k` / lệch `> 50k` | `<= 50k` tự `CLOSED`; `> 50k` sang `PENDING_APPROVAL` chờ `OWNER` | Ánh xạ `AC9_3–9_5` | `[ ]` |
| TC-QR-01 | Webhook QR đúng chữ ký / sai chữ ký / lặp | Đơn tạo QR động | Gửi webhook HMAC hợp lệ, sai, và lặp lại | Hợp lệ chốt đơn; sai bị từ chối; lặp không cộng 2 lần | Sprint 3 / PoC-2 | `[ ]` |

## 4. Cache, Hiệu năng & Bảo mật

| Mã TC | Tên kịch bản | Cách thực hiện | Kết quả mong đợi | Số liệu thực tế | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- |
| TC-CACHE-01 | Cache backend HIT/MISS | Gọi `GET /categories` 2 lần liên tiếp | Lần 1 `X-Cache: MISS`, lần 2 `X-Cache: HIT` | `[Chờ điền]` | `[ ]` |
| TC-CACHE-02 | Xóa cache tự động khi sửa | `PATCH /categories/{id}` → `GET /categories` | Dữ liệu mới hiển thị ngay (`X-Cache: MISS`) | `[Chờ điền]` | `[ ]` |
| TC-CACHE-03 | Conditional GET (`ETag`) | Gửi lại request kèm `If-None-Match` | Trả `304 Not Modified` | `[Chờ điền]` | `[ ]` |
| TC-PERF-01 | Độ trễ 100 giao dịch (AC15.1) | Chạy `run_tests.php` | 95% giao dịch `< 3 giây` | `[Chờ điền]` | `[ ]` |
| TC-PERF-02 | So sánh tải Trước vs Sau Cache | `perf_and_security_test.php --requests=40` | Cold (tắt cache) vs Warm (bật cache) | RPS/Avg/P95: `[Chờ điền]` | `[ ]` |
| TC-SEC-01 | CORS giả mạo & Security Headers | `Origin: http://localhost.evil.com` | Không trả `ACAO`; đủ 3 security headers | `[Chờ điền]` | `[ ]` |
| TC-SEC-02 | CSV Formula Injection | Tên SKU bắt đầu bằng `=1+1` → Xuất CSV | Giá trị được thêm dấu `'` ở đầu ô | `[Chờ điền]` | `[ ]` |
| TC-SEC-03 | Rate Limit login | Gửi >15 lần `POST /auth/login`/phút | Trả `429 TOO_MANY_REQUESTS` kèm `Retry-After` | `[Chờ điền]` | `[ ]` |

### Bảng điền kết quả đo hiệu năng (từ `perf_and_security_test.php`)

| Endpoint | Chế độ | Số request | RPS (req/s) | Latency Avg (ms) | Latency P95 (ms) | Tỉ lệ Cache HIT | ETag 304 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `/api/v1/categories` | Tắt cache (`CACHE_ENABLED=false`) | 40 | `[Điền]` | `[Điền]` | `[Điền]` | 0 / 40 | — |
| `/api/v1/categories` | Bật cache (`CACHE_ENABLED=true`) | 40 | `[Điền]` | `[Điền]` | `[Điền]` | 39 / 40 | `[PASS/FAIL]` |
| `/api/v1/skus?page=1&size=20` | Tắt cache (`CACHE_ENABLED=false`) | 40 | `[Điền]` | `[Điền]` | `[Điền]` | 0 / 40 | — |
| `/api/v1/skus?page=1&size=20` | Bật cache (`CACHE_ENABLED=true`) | 40 | `[Điền]` | `[Điền]` | `[Điền]` | 39 / 40 | `[PASS/FAIL]` |
