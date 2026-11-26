# DECISIONS.md — Ghi nhận Quyết định Kiến trúc & Xử lý Mâu thuẫn

Tài liệu này ghi nhận các quyết định kỹ thuật và cách giải quyết mâu thuẫn giữa Báo cáo Đồ án (Bước 1–5), Prompt Sprint 1–2 và yêu cầu triển khai trên **XAMPP**.

Thứ tự ưu tiên áp dụng: **Acceptance Criteria > Business Rule (BR) > FR/NFR > Thiết kế Bước 3 > Prompt**.

---

## 1. Chuyển đổi nền tảng công nghệ sang XAMPP

| Hạng mục | Đề xuất ban đầu (Bước 5) | Quyết định áp dụng | Lý do |
|:---|:---|:---|:---|
| Runtime & Web Server | Docker + Spring Boot (Java 21) + Nginx | **XAMPP (Apache + PHP 8.0 + MariaDB 10.4)** | Theo yêu cầu trực tiếp của người dùng ("xây dựng hệ thống chạy bằng xampp"). Báo cáo Bước 5 mục *Giả định và việc cần chốt* cũng cho phép thay bằng công cụ tương đương mà không đổi quy trình hay thiết kế. |
| CSDL | MySQL 8 (InnoDB) | **MariaDB 10.4 (InnoDB)** đi kèm XAMPP | Tương thích cú pháp MySQL, hỗ trợ đầy đủ giao dịch ACID, `FOR UPDATE`, `CHECK` constraint, cột sinh `GENERATED ALWAYS AS (...) PERSISTENT` có chỉ mục `UNIQUE`, và `DATETIME(3)`. |
| Migration | Flyway | **Script SQL đánh số (`V1__erd_v1.sql`, `V2__seed_base.sql`, `V3__seed_demo.sql`) + `database/migrate.php`** | Tự động theo dõi phiên bản trong bảng `schema_migrations`, chạy lại từ CSDL trống một lệnh, không cần cài Java/Flyway CLI. |
| Backend API | Spring Boot 3 | **PHP 8.0 REST API (`/api/v1`)** theo mô-đun (`auth, user, catalog, inventory, sales, shift, audit, common`) | Chạy trực tiếp trên Apache của XAMPP không cần biên dịch hay dịch vụ nền bổ sung; không phụ thuộc Composer. |
| Frontend | React 18 + Vite + TypeScript + Tailwind | **Giữ nguyên React 18 + Vite + TypeScript + Tailwind + `@zxing/browser`** | Biên dịch ra thư mục tĩnh (`public/`) phục vụ cùng origin với `/api/v1` qua Apache `.htaccess`, vừa hỗ trợ phát triển bằng `npm run dev`. |

---

## 2. Xử lý mâu thuẫn giữa Báo cáo, Prompt và Thiết kế

### D-01: HTTP Status khi khách đưa thiếu tiền (`CASH_INSUFFICIENT`)
- **Mâu thuẫn:** Sequence Diagram SD1 ghi `400: khách đưa chưa đủ`, trong khi Bảng *Quy ước API và mã lỗi* (Bước 3) và Prompt mục 7 ghi `409 CASH_INSUFFICIENT`.
- **Lựa chọn:** Trả **`409 Conflict`** với `{"code": "CASH_INSUFFICIENT", "message": "Tiền khách đưa chưa đủ", "details": {...}}`.
- **Lý do:** Bảng Quy ước API là hợp đồng chính thức và khớp với Prompt mục 7.

### D-02: Quyền lập phiếu nhập kho (`POST /goods-receipts`) cho Chủ cửa hàng
- **Mâu thuẫn:** Ma trận quyền Bước 3 chỉ ghi `WAREHOUSE` có quyền C/U trên `GOODS_RECEIPT` (`OWNER` chỉ R), nhưng Prompt mục 8.4 (màn hình 5) và 8.3 (menu Chủ cửa hàng) ghi "Lập phiếu nhập (Kho, Chủ)".
- **Lựa chọn:** Cho phép cả `WAREHOUSE` và `OWNER` tạo, sửa (DRAFT) và xác nhận phiếu nhập; `CASHIER` bị từ chối `403 FORBIDDEN` và ghi `AUDIT_LOG` `ACCESS_DENIED`.
- **Lý do:** Đảm bảo menu của Chủ cửa hàng hoạt động nhất quán khi demo, đồng thời vẫn kiểm chứng đúng AC1.2 khi Thu ngân truy cập trái quyền.

### D-03: Bổ sung 3 hạng mục nhỏ phục vụ Demo trọn vẹn Sprint 1–2
- **Bổ sung:**
  1. Trang **Tồn kho tối giản, chỉ đọc** sử dụng `GET /api/v1/inventory` (hỗ trợ lọc `q`, trả danh sách SKU kèm từng đợt hàng `batches`, đánh dấu đợt hết hạn và tính `available_qty`).
  2. API `GET /api/v1/shifts` hỗ trợ lọc `?status=PENDING_APPROVAL` dành cho `OWNER`.
  3. **Trang chủ Chủ cửa hàng** hiển thị thẻ "Ca chờ xác nhận" và các lối tắt tới Danh mục, Tài khoản, Nhập kho, Tồn kho.
- **Lý do:** Cần thiết để chứng minh trực quan AC14.1, AC15.3 và AC9.5 trong kịch bản demo.

### D-04: Phiên xem trước nhập CSV (`importId`) trên môi trường PHP stateless
- **Vấn đề:** PHP trên Apache xử lý mỗi HTTP request độc lập, không có bộ nhớ RAM chia sẻ như JVM.
- **Lựa chọn:** Lưu dữ liệu phiên xem trước CSV vào tệp tạm JSON tại `backend/storage/imports/{importId}.json` kèm thời hạn TTL 30 phút; tự động dọn tệp hết hạn khi có phiên mới.
- **Lý do:** Đáp ứng chính xác cơ chế `POST /skus/import/preview` → `POST /skus/import/confirm` với TTL 30 phút mà không cần Redis.

### D-05: Cột sinh `GENERATED ALWAYS AS` trên MariaDB 10.4
- **Vấn đề:** MariaDB 10.4 yêu cầu cú pháp `AS (...) PERSISTENT` (hoặc `VIRTUAL`) khi đánh chỉ mục `UNIQUE` trên InnoDB, và không cho phép dùng biểu thức hàm không xác định trong cột sinh.
- **Lựa chọn:** Dùng `PERSISTENT` cho các cột sinh ràng buộc duy nhất một phần:
  - `BATCH.no_expiry_sku_id BIGINT AS (IF(expiry_date IS NULL, sku_id, NULL)) PERSISTENT UNIQUE`
  - `SHIFT.open_cashier_id BIGINT AS (IF(status = 'OPEN', cashier_id, NULL)) PERSISTENT UNIQUE`
  - `PAYMENT.success_order_id BIGINT AS (IF(status = 'SUCCESS', order_id, NULL)) PERSISTENT UNIQUE`
- **Lý do:** Đảm bảo lớp chặn cuối cùng ở CSDL hoạt động thực sự trên MariaDB 10.4 của XAMPP.

### D-06: Xác thực JWT qua Cookie `HttpOnly`
- **Lựa chọn:** Dùng JWT ký HMAC-SHA256 (`HS256`) lưu trong cookie `taphoa_token` với thuộc tính `HttpOnly; SameSite=Strict; Path=/` (tắt `Secure` khi chạy `http://localhost` trên XAMPP, bật khi `APP_COOKIE_SECURE=true`). Payload chỉ chứa `uid`, `iat`, `exp` (8 giờ). Mỗi request đều truy vấn lại `USER_ACCOUNT` và `USER_ROLE` từ CSDL.
- **Lý do:** Đảm bảo khóa tài khoản (AC6.4) và đổi vai trò (AC6.3) có hiệu lực tức thì ngay ở thao tác kế tiếp.

### D-07: Quy ước định dạng mã nội bộ và mã tham chiếu đơn
- `SKU.internal_code`: `NB` + 8 chữ số đệm 0 theo `sku_id` (ví dụ `NB00000001`), sinh tự động khi tạo SKU.
- `SALES_ORDER.ref_code`: `HD` + `yyMMdd` (theo múi giờ `Asia/Ho_Chi_Minh`) + `order_id` đệm 0 thành 5 chữ số (ví dụ `HD26112300001`), chỉ chứa chữ và số, có ràng buộc `UNIQUE`.

### D-08: Bảo vệ bảng `AUDIT_LOG` chỉ ghi thêm (Append-Only)
- **Lựa chọn:** Ứng dụng không có bất kỳ câu lệnh `UPDATE` hay `DELETE` nào trên `audit_log`; đồng thời tạo trigger `trg_audit_log_no_update` và `trg_audit_log_no_delete` chặn sửa/xóa ngay ở mức CSDL (kể cả khi dùng tài khoản `root` mặc định của XAMPP).
- **Lý do:** Trên XAMPP mặc định người dùng thường kết nối bằng `root`, nên dùng trigger đảm bảo nguyên tắc BR-10 bất kể quyền user MySQL.

### D-09: Quyền truy cập `POST /orders/{id}/items` và `GET /skus/by-code/{code}`
- Khi POS quét mã, frontend gọi `GET /skus/by-code/{code}` (hoặc gọi thẳng `POST /orders/{id}/items` với `barcode` hoặc `sku_id`). Backend hỗ trợ cả hai (`sku_id` hoặc `code` trong `POST /orders/{id}/items`), luôn kiểm tra `ITEM_DISCONTINUED`, `EXPIRED_STOCK`, `OUT_OF_STOCK` ở máy chủ và trả về toàn bộ giỏ hàng với giá và tổng tiền do máy chủ tính.

### D-10: Xử lý lỗi giữa chừng (AC15.5) trong kiểm thử
- Để kiểm thử rollback nguyên tử (AC15.5) trên PHP/MariaDB thật, dịch vụ thanh toán hỗ trợ hook/cờ tiêm lỗi chỉ kích hoạt khi gọi từ bộ test tích hợp (`$faultInjector`), đảm bảo ngắt giữa bước ghi `PAYMENT` và bước trừ `BATCH` sẽ rollback toàn bộ giao dịch.
