# Kịch bản Kiểm thử Hệ thống TapHoa POS

> **Cập nhật v4 ngày 27/12/2026.** Xem [báo cáo v4](UI_V4.md) về quyền POS, giảm giá, phân bổ lô, chi tiết đơn, 16 ca giao diện bổ sung và 15 ca PHP cần chạy trên XAMPP. Các kết quả bên dưới thuộc lần rà soát trước.


Có 32 kịch bản TC của nhóm. Các ca F01–F32 do người rà soát bổ sung và chạy độc lập trong jsdom. Xem ../qa/KET_QUA_32_CA.csv. Hai tập chỉ giao nhau một phần.
Không quy đổi trạng thái kiểm thử thành phần sang kết quả hệ thống. Tình trạng dưới đây áp dụng cho bản đề xuất ngày 27/12/2026.

## 1. Xác thực, Phân quyền & Quản lý Người dùng (US-01, US-06)

| Mã TC | Tên kịch bản | Tiền điều kiện | Các bước chính | Kết quả mong đợi | Thực tế / Ghi chú | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-AUTH-01 | Tạo tài khoản CASHIER | Đăng nhập `OWNER` | `POST /users` với role `CASHIER` | Trả `201`, có `temporary_password`, mật khẩu được băm bcrypt | Ánh xạ `AC6_1` | Chờ kiểm thử trên XAMPP |
| TC-AUTH-02 | Trùng username không phân biệt hoa/thường | Đã có `cashier1` | `POST /users` với `CASHIER1` | Trả `409 DUPLICATE_USERNAME` | Ánh xạ `AC6_2` | Chờ kiểm thử trên XAMPP |
| TC-AUTH-03 | Sai mật khẩu | Tài khoản `ACTIVE` | `POST /auth/login` sai pass | Trả `401 BAD_CREDENTIALS`, ghi `LOGIN_FAILED` vào `audit_log` | Ánh xạ `AC1_3` | Chờ kiểm thử trên XAMPP |
| TC-AUTH-04 | Nhân viên gọi API chỉ dành cho OWNER | Cookie `CASHIER` | Gọi `GET /users` hoặc `POST /categories` | Trả `403 FORBIDDEN`, ghi `ACCESS_DENIED` | Ánh xạ `AC1_1`, `AC1_2` | Chờ kiểm thử trên XAMPP |
| TC-AUTH-05 | Khóa tài khoản đang đăng nhập | Cookie hợp lệ | `OWNER` khóa user → user gọi API tiếp | Bị chặn ngay (`403 ACCOUNT_LOCKED`), giữ lịch sử | Ánh xạ `AC6_4` | Chờ kiểm thử trên XAMPP |
| TC-AUTH-06 | Không cho khóa/gỡ quyền OWNER cuối | Chỉ còn 1 `OWNER` | Khóa hoặc đổi role chính `OWNER` | Bị từ chối | Ánh xạ `AC6_6` | Chờ kiểm thử trên XAMPP |
| TC-AUTH-07 | Reset mật khẩu | User tồn tại | `POST /users/{id}/reset-password` | Mật khẩu cũ không đăng nhập được nữa | Ánh xạ `AC6_5` | Chờ kiểm thử trên XAMPP |
| TC-AUTH-08 | Đăng xuất xóa sạch cache FE | Đang đăng nhập | Bấm Đăng xuất → mở lại bằng user khác | Không còn dữ liệu cũ trong React Query cache | Test thủ công SEC-03 | Đạt phần xóa dữ liệu F07. Chờ đổi tài khoản thật |
| TC-AUTH-09 | Redirect sau đăng nhập đúng quyền | Stale state `/reports` | Đăng nhập bằng `CASHIER` | Chuyển về `/pos`, không đẩy vào `/reports` | Test sửa BUG-08 | Đạt ở thành phần F03. Chờ tích hợp |

## 2. Danh mục, SKU, CSV Import & Nhập kho (US-02, US-03, US-04, US-05, US-14)

| Mã TC | Tên kịch bản | Tiền điều kiện | Các bước chính | Kết quả mong đợi | Thực tế / Ghi chú | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-CAT-01 | Sửa nhóm hàng trùng tên | Có nhóm A và B | `PATCH /categories/{B}` thành tên A | Trả `409 DUPLICATE_CATEGORY` | Test sửa BUG-02 | Chờ kiểm thử trên XAMPP |
| TC-SKU-01 | Tạo SKU & tra mã vạch | Có danh mục | `POST /skus` → `GET /skus/by-code/{code}` | Trả `201` và tìm đúng SKU | Ánh xạ `AC2_1` | Chờ kiểm thử trên XAMPP |
| TC-SKU-02 | Tạo SKU giá âm | Đăng nhập `OWNER` | `POST /skus` với `price: -500` | Trả `400 VALIDATION_ERROR` | Test sửa BUG-01 | Chờ kiểm thử trên XAMPP |
| TC-SKU-03 | Trùng mã vạch / không mã vạch | Đã có SKU | Tạo trùng barcode / tạo barcode rỗng | Trùng trả `409`; rỗng tự sinh `NB000000XX` | Ánh xạ `AC2_2`, `AC2_3` | Chờ kiểm thử trên XAMPP |
| TC-CSV-01 | Import 300 dòng (5 dòng lỗi) | File `skus_300.csv` | Preview → Confirm | Lưu đúng 295 dòng hợp lệ, bỏ qua 5 lỗi | Ánh xạ `AC3_1`, `AC3_3` | Chờ kiểm thử trên XAMPP |
| TC-CSV-02 | Import sai header | `skus_broken_header.csv` | `POST /skus/import/preview` | Trả `400 CSV_MISSING_COLUMN` | Ánh xạ `AC3_2` | Chờ kiểm thử trên XAMPP |
| TC-GR-01 | Nhập hàng có HSD thiếu ngày / quá hạn | SKU `has_expiry=true` | Tạo phiếu nhập thiếu HSD / HSD quá khứ | Thiếu trả `400`; quá hạn trả `409` | Ánh xạ `AC14_2`, `AC14_3` | Chờ kiểm thử trên XAMPP |
| TC-GR-02 | Trùng số phiếu giao / SKU lạ / gộp lô | `WAREHOUSE` | Gửi phiếu nhập tương ứng | Trả lỗi đúng mã; SKU không HSD gộp 1 lô | Ánh xạ `AC14_4–14_6` | Chờ kiểm thử trên XAMPP |

## 3. Ca làm việc, Bán hàng POS, FEFO & Thanh toán QR (US-07 → US-15)

| Mã TC | Tên kịch bản | Tiền điều kiện | Các bước chính | Kết quả mong đợi | Thực tế / Ghi chú | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-POS-01 | Tạo đơn khi chưa mở ca | `CASHIER` chưa mở ca | `POST /orders` | Bị từ chối; UI hiện dialog mở ca bắt buộc | Ánh xạ `AC9_1`, `AC9_2` | Đạt phần giao diện F08–09. Chờ API |
| TC-POS-02 | Thanh toán tiền mặt & mã đơn duy nhất | Đang có ca mở | Quét hàng → Nhập tiền → `F9` | Đơn `PAID`, mã `HD...` duy nhất, trừ tồn FEFO, làm mới số tồn ở dropdown | Ánh xạ `AC8_1–8_3` & BUG-06 | Đạt phần giao diện F13–19. Chờ FEFO và mã đơn thật |
| TC-POS-03 | Đóng hộp thoại QR khi chưa trả tiền | Đơn AWAITING_QR, đang hiện mã | Chọn Hủy QR, máy chủ xác nhận đơn đã về DRAFT | Giỏ hàng vẫn còn nguyên, không bị xóa trắng | Test sửa BUG-05 | Đạt F20 khi hủy thành công. Xem thêm F21–25 |
| TC-POS-04 | Không bán hàng chỉ còn lô hết hạn | Chỉ có lô `expiry_date <= hôm nay` | Thêm vào đơn / thanh toán | Bị chặn bán | Ánh xạ `AC15_4` | Chờ kiểm thử trên XAMPP |
| TC-POS-05 | 10 luồng tranh mua tồn cuối = 1 (PoC-1) | SKU tồn 1 | Chạy `concurrent_worker.php` 10 luồng | Đúng 1 luồng thành công, 9 luồng `OUT_OF_STOCK`, không âm kho | Ánh xạ PoC-1 | Chờ kiểm thử trên XAMPP |
| TC-POS-06 | Đóng ca lệch trong/ngoài ngưỡng 50.000đ | Ca có phát sinh | Đóng ca lệch `<= 50k` / lệch `> 50k` | `<= 50k` tự `CLOSED`; `> 50k` sang `PENDING_APPROVAL` chờ `OWNER` | Ánh xạ `AC9_3–9_5` | Chờ kiểm thử trên XAMPP |
| TC-QR-01 | Webhook QR đúng chữ ký / sai chữ ký / lặp | Đơn tạo QR động | Gửi webhook HMAC hợp lệ, sai, và lặp lại | Hợp lệ chốt đơn; sai bị từ chối; lặp không cộng 2 lần | Sprint 3 / PoC-2 | Chờ kiểm thử trên XAMPP |

## 4. Cache, Hiệu năng & Bảo mật

| Mã TC | Tên kịch bản | Cách thực hiện | Kết quả mong đợi | Số liệu thực tế | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- |
| TC-CACHE-01 | Cache backend HIT/MISS | Gọi `GET /categories` 2 lần liên tiếp | Lần 1 `X-Cache: MISS`, lần 2 `X-Cache: HIT` | Chưa đo | Chờ HTTP, cache trống trước lần đầu |
| TC-CACHE-02 | Xóa cache tự động khi sửa | `PATCH /categories/{id}` → `GET /categories` | Dữ liệu mới hiển thị ngay (`X-Cache: MISS`) | Chưa đo | Chờ HTTP, cần đổi dữ liệu thực tế |
| TC-CACHE-03 | Conditional GET (`ETag`) | Gửi lại request kèm `If-None-Match` | Trả `304 Not Modified` | Chưa đo | Chờ HTTP, dùng ETag của danh mục |
| TC-PERF-01 | Độ trễ 100 giao dịch (AC15.1) | Chạy `run_tests.php` | Ít nhất 95/100 giao dịch `≤ 3 giây` | Chưa đo | Chờ MariaDB và số đo AC15.1 |
| TC-PERF-02 | So sánh tải Trước vs Sau Cache | `perf_and_security_test.php --requests=40` | BYPASS so với MISS rồi HIT. Kiểm tra số HTTP 200 hợp lệ | Chưa đo RPS, trung bình và P95 | Chờ hai lượt đo độc lập |
| TC-SEC-01 | CORS giả mạo & Security Headers | `Origin: http://localhost.evil.com` | Không trả `ACAO`; đúng 4 header bảo mật | Chưa đo | Chờ HTTP |
| TC-SEC-02 | CSV Formula Injection | Tên SKU bắt đầu bằng `=1+1` → Xuất CSV | Giá trị được thêm dấu `'` ở đầu ô | Chưa đo | Chờ unit PHP và xuất CSV thật |
| TC-SEC-03 | Rate Limit login | Gửi >15 lần `POST /auth/login`/phút | Trả `429 TOO_MANY_REQUESTS` kèm `Retry-After` | Chưa đo | Chờ unit PHP và HTTP 429 |


## 5. Bằng chứng cần lưu trên XAMPP

- CACHE-01 đến 03 áp dụng cho GET /categories. Khi bật và cache rỗng, kỳ vọng MISS rồi HIT. Với PATCH, thay tên một nhóm thử nghiệm, đọc lại ngay và đối chiếu tên, ETag mới và MISS. Gửi lại If-None-Match bằng ETag hiện hành để xác nhận 304. Khôi phục tên sau thử.
- PERF-02 dùng hai lượt 40 GET mỗi endpoint, theo hướng dẫn ở README_QA.md. Không ghi các giá trị dự kiến vào cột thực đo. GET /skus có số lượng động, dùng để đối chiếu và không yêu cầu HIT hoặc 304. Tách lỗi kết nối và mã ngoài 200. Ghi ngày, phiên bản, cấu hình máy, số SKU, RPS, trung bình và P95.
- Bổ sung kiểm thử giao diện tại 390, 1024 và 1280 px. Kiểm tra không cuộn ngang cả trang, nút thanh toán không bị khuất, phím Tab đi đúng thứ tự, F2, Enter, Esc và F9 hoạt động. Mở trực tiếp và tải lại đường dẫn /taphoa/shifts/5 với dữ liệu thử phù hợp.
- Đối chiếu POS mục 4.1 và quyền OWNER mục 5 của DESIGN_SYSTEM.md với quyết định nghiệp vụ trước khi kết luận. Kiểm tra chuyển tài khoản trên máy dùng chung, đóng ca ở máy khác và thay đổi ngưỡng nhóm.
