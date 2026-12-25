# Kịch bản Kiểm thử Hệ thống — TapHoa POS (Chức năng, Cache, Hiệu năng & Bảo mật)

Tài liệu này tổng hợp đầy đủ các bộ kịch bản kiểm thử đã chạy và nghiệm thu thực tế trên **XAMPP (Apache + PHP 8.0.30 + MariaDB 10.4.32)** và **Vitest 5.1.2**.

---

## Phần 1 — Kịch bản kiểm thử Chức năng (22/22 User Story)

| Nhóm kịch bản | Mã kiểm thử / Tham chiếu | Điều kiện tiên quyết | Các bước thực hiện | Kết quả mong đợi |
|:---|:---|:---|:---|:---|
| **TC-01: Auth & RBAC** | `US-01`, `US-06` (`AC1.1–1.4`, `AC6.1–6.6`) | CSDL có sẵn `owner`, `cashier`, `warehouse`, `multi` | 1. Đăng nhập sai mật khẩu.<br>2. Dùng `cashier` gọi `GET /users` hoặc `POST /skus`.<br>3. Đăng nhập `multi` kiểm tra menu.<br>4. Thử khóa hoặc gỡ quyền `OWNER` cuối cùng. | Sai MK trả `401`; ngoài quyền trả `403 FORBIDDEN` + ghi `AUDIT_LOG ACCESS_DENIED`; `multi` có hợp quyền; khóa Chủ cuối trả `409 LAST_OWNER`. |
| **TC-02: SKU & CSV 300 dòng** | `US-02`, `US-03` (`AC2.1–2.4`, `AC3.1–3.3`) | Đăng nhập `owner` | 1. Tạo SKU mới không mã vạch.<br>2. Tạo SKU trùng mã vạch.<br>3. Import `skus_broken_header.csv`.<br>4. Import `skus_300.csv` (295 đúng, 5 lỗi) rồi Xác nhận. | Tự sinh `NB...`; trùng mã trả `409`; thiếu cột từ chối `400 CSV_MISSING_COLUMN`; xem trước tách 5 lỗi và chỉ lưu 295 dòng đúng. |
| **TC-03: Nhập kho & FEFO** | `US-14`, `US-15` (`AC14.1–14.6`, `AC15.3–15.4`) | Đăng nhập `warehouse` | 1. Nhập hàng có HSD thiếu ngày hoặc HSD ≤ hôm nay.<br>2. Nhập phiếu `PG-001` với 2 đợt HSD khác nhau rồi nhập trùng `PG-001`.<br>3. Bán hàng trên POS. | Thiếu HSD trả `400`, hết hạn/trùng phiếu trả `409`; khi bán tự trừ đợt có HSD gần nhất trước (`EXPIRED_STOCK` chặn đợt đã hết hạn). |
| **TC-04: POS, Tiền mặt & Ca** | `US-07`, `US-08`, `US-09` (`AC7.1–9.5`) | Đăng nhập `cashier` | 1. Vào `/pos` khi chưa mở ca.<br>2. Mở ca 1.000.000đ.<br>3. Quét mã đúng, mã lạ, ngừng bán, vượt tồn.<br>4. Thanh toán thiếu vs đủ tiền.<br>5. Đóng ca lệch 20.000đ và ca lệch 120.000đ. | Bắt buộc mở ca; mã lạ `404`; thiếu tiền khóa nút xác nhận (`409 CASH_INSUFFICIENT`); lệch ≤ 50k tự đóng, > 50k chờ Chủ duyệt. |
| **TC-05: QR động, Webhook PoC-2 & Ngoại lệ** | `US-10`, `US-11`, `US-12`, `US-13` | `cashier` tạo QR; dùng `payment-simulator/` | 1. Tạo QR giữ đơn vị tồn cuối (thử bán tiền mặt ở tab khác).<br>2. Gửi sai chữ ký HMAC.<br>3. Gửi đúng tiền và gửi lặp cùng `bank_txn_id`.<br>4. Gửi sai tiền và gửi trễ sau 5 phút.<br>5. Chủ xử lý tại `/qr-exceptions`. | Tạm giữ tồn chặn đơn khác; sai chữ ký `401`; gửi lặp trả `DUPLICATE_IGNORED` không trừ tồn lần 2; sai tiền → `PENDING_REVIEW`; trễ → `LATE`; Chủ duyệt tay hoặc hủy nhả tồn. |
| **TC-06: Đổi giá, Điều chỉnh tồn & Báo cáo** | `US-04`, `US-05`, `US-16..22` | `owner` và `warehouse` | 1. Đổi giá 20 SKU (đã có đơn nháp cũ).<br>2. Xuất in & Kho xác nhận thay tem.<br>3. Kho đề xuất giảm tồn hỏng, Chủ duyệt/từ chối.<br>4. Xem Cảnh báo, Dashboard, 3 Báo cáo & xuất CSV, Audit Log diff JSON. | Đơn cũ giữ giá cũ; 20/20 tem xác nhận; duyệt điều chỉnh ghi `ADJUST` & khớp Thẻ kho; CSV có UTF-8 BOM mở chuẩn Excel. |

---

## Phần 2 — Kịch bản kiểm thử Cache Frontend & Backend

| Mã | Mục tiêu kiểm thử | Thao tác thực hiện | Kết quả đo / Kỳ vọng đạt |
|:---|:---|:---|:---|
| **TC-CACHE-01** | Cache Backend `HIT`/`MISS` & Invalidaton | Gọi `GET /api/v1/dashboard/summary` (lần 1 xóa cache trước → `MISS`), gọi lặp 10 lần → `HIT`; sau đó phát sinh giao dịch hoặc gọi `invalidateReportCaches()` rồi gọi lại. | Lần 1 `X-Cache: MISS` (**77,15 ms**); 10 lần lặp `X-Cache: HIT` (trung bình **25,81 ms**, nhanh hơn **~3x**); sau thay đổi dữ liệu tự chuyển `MISS` và cập nhật số liệu mới. |
| **TC-CACHE-02** | Giao thức `ETag` / `304 Not Modified` | Gọi `GET /categories`, `GET /alerts`, `GET /reports/revenue`, `GET /dashboard/summary`, lấy giá trị `ETag` gửi kèm header `If-None-Match`. | Máy chủ trả **HTTP `304 Not Modified`** (rỗng body, tiết kiệm băng thông mạng). |
| **TC-CACHE-03** | HTTP Cache trình duyệt trên Apache & Code Splitting | Gọi `GET /taphoa/` (`index.html`) và `GET /taphoa/assets/index-*.js`. Kiểm tra bảng kích thước chunk `vite build`. | `index.html`: `Cache-Control: no-cache, no-store, must-revalidate`; `assets/*`: `Cache-Control: public, max-age=31536000, immutable`. Bundle chính giảm từ `1.542,59 kB` xuống `427,62 kB` (tách 4 vendor chunk ổn định). |
| **TC-CACHE-04** | Frontend Persistent Query Cache & Dọn khi Logout | Lưu `categories` vào `localStorage` qua `clientCache`, đọc trước và sau TTL; gọi `logout()`. | Trước TTL đọc khớp 100%, sau TTL tự xóa trả `null`; dữ liệu nhạy cảm (`orders`, `current-shift`, `audit-logs`) không được cache; khi `logout()` xóa sạch cache query. |

---

## Phần 3 — Kịch bản kiểm thử Hiệu năng

| Mã | Kịch bản | Quy mô / Công cụ | Ngưỡng đạt | Kết quả đo thực tế |
|:---|:---|:---|:---|:---|
| **TC-PERF-01** | PoC-1 Tranh chấp tồn kho đồng thời | `concurrent_worker.php`: 10 tiến trình PHP thật cùng thanh toán SKU có tồn `= 1` | Đúng 1 đơn thành công, 9 đơn `OUT_OF_STOCK`, tồn = 0 | **Đạt:** 1 thành công, 9 trả `409 OUT_OF_STOCK`, tồn cuối = `0` (`777,5 ms`). |
| **TC-PERF-02** | AC15.1 Độ trễ trừ tồn giao dịch bán hàng | `run_tests.php`: 100 giao dịch thanh toán liên tiếp trên MariaDB thật | ≥ 95% giao dịch ≤ `3.000 ms` | **Đạt:** `100/100 ≤ 3.000 ms` (trung bình `10,70 ms`, p95 = `15,42 ms`, tối đa `17,19 ms`). |
| **TC-PERF-03** | Độ trễ HTTP API đọc tồn kho qua Apache | Gọi tuần tự 30 lần `GET /api/v1/inventory` có cookie phiên | p95 ≤ `500 ms` | **Đạt:** trung bình `44,66 ms`, p95 = `60,60 ms`, tối đa `66,87 ms`. |
| **TC-PERF-04** | So sánh hiệu năng trước/sau tối ưu Cache + Splitting | Dashboard API (`MISS` vs `HIT`) & Frontend bundle size (`vite build`) | Giảm độ trễ ≥ 30%; không còn chunk > 500 kB | **Đạt:** Dashboard giảm từ `77,15 ms` → `25,81 ms`; bundle app chính giảm từ `1.542,59 kB` → `427,62 kB` (0 cảnh báo chunk). |

---

## Phần 4 — Kịch bản kiểm thử Bảo mật

| Mã | Mối nguy (OWASP / Nghiệp vụ) | Thao tác tấn công thử nghiệm | Kết quả kỳ vọng & thực tế đạt |
|:---|:---|:---|:---|
| **TC-SEC-01** | Brute-force mật khẩu | Gửi liên tiếp 5 lần sai mật khẩu tới `POST /api/v1/auth/login`, sau đó thử lần thứ 6 (kể cả mật khẩu đúng). | Lần 1–5 trả `401 BAD_CREDENTIALS`; **lần 6 bị chặn `HTTP 429 TOO_MANY_REQUESTS`** và ghi `AUDIT_LOG LOGIN_RATE_LIMITED`. |
| **TC-SEC-02** | SQL Injection | Gửi `' OR '1'='1`, `owner' --` vào login; gửi `'; DROP TABLE sku; --` vào `GET /skus?q=`. | Toàn bộ câu lệnh dùng PDO Prepared Statements → không vượt xác thực (`401`), không rò lỗi SQL, bảng `sku` an toàn (`0` bản ghi khớp). |
| **TC-SEC-03** | Giả mạo JWT & Cookie | Sửa phần chữ ký của cookie `taphoa_token` và gọi `GET /auth/me`. Kiểm tra cờ `HttpOnly; SameSite=Strict`. | Từ chối `401 UNAUTHENTICATED`; cookie mang đủ `HttpOnly; SameSite=Strict` (+ `Secure` khi bật HTTPS). |
| **TC-SEC-04** | Leo thang đặc quyền & IDOR | `cashier` gọi API của `owner`; `cashier` B truy vấn ca/đơn của `cashier` A. | Bị chặn `403 FORBIDDEN` + ghi `AUDIT_LOG ACCESS_DENIED`; không thấy đơn của thu ngân khác. |
| **TC-SEC-05** | Lộ mã nguồn / `.env` qua Apache | Truy cập trực tiếp `GET /.env`, `GET /backend/src/common/Jwt.php`, `GET /backend/storage/imports/`, `GET /database/migrate.php`. | Toàn bộ 4/4 đường dẫn bị Apache chặn trả **`HTTP 403 Forbidden`**. |
| **TC-SEC-06** | Thiếu Security Headers HTTP | Kiểm tra header phản hồi của API và SPA. | Có đủ `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy: camera=(self)`. |
| **TC-SEC-07** | Giả mạo Webhook & Phát lại | Gửi `POST /api/v1/webhooks/payment` sai `X-Webhook-Signature`; gửi lặp cùng `bank_txn_id`. | Sai chữ ký → `401 INVALID_SIGNATURE`; lặp mã GD → `DUPLICATE_IGNORED` (idempotent). |
| **TC-SEC-08** | CSV Formula / DDE Injection | Xuất CSV chứa chuỗi `=CMD("calc")`, `+SUM(A1:A2)`, `@HYPERLINK(...)`, `-abc`, và số âm `-3`. | Chuỗi công thức bị thêm tiền tố `'` (`'=CMD(...)`); số âm `-3` giữ nguyên là `-3`. |
