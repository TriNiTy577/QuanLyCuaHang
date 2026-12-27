> Tài liệu do nhóm gửi kèm bản test. Các kết luận và số liệu dự kiến ở đây chưa được xác nhận đầy đủ. Xem tài liệu mới ở thư mục cha.

# Báo cáo Rà soát Bảo mật (TapHoa POS)

> Phạm vi: Xác thực & phiên đăng nhập, phân quyền RBAC, SQL Injection, XSS, CORS, CSV Import/Export, Thanh toán QR & Webhook, Cache & Header bảo mật.
> Phương pháp: Rà soát mã nguồn tĩnh (SAST) kết hợp kịch bản kiểm thử tự động `backend/tests/perf_and_security_test.php`.

## 1. Các cơ chế bảo mật ĐÃ ĐẠT (Xác minh trực tiếp từ mã nguồn)

| Hạng mục | Bằng chứng trong mã nguồn | Đánh giá |
| :--- | :--- | :--- |
| **Mật khẩu & băm** | `UserService.php` dùng `password_hash($password, PASSWORD_BCRYPT, ['cost' => 10])`; `AuthService.php` dùng `password_verify()`, không ghi mật khẩu vào `audit_log`. | ĐẠT |
| **Phiên đăng nhập & Cookie** | `Jwt.php` ký `HS256`, kiểm tra chữ ký bằng `hash_equals()`, có `exp` (8 giờ), lưu trong cookie `HttpOnly` + `SameSite=Strict`. Frontend không lưu token trong `localStorage`/`sessionStorage` (0 kết quả quét). | ĐẠT |
| **Kiểm tra quyền theo thời gian thực** | `AuthService::authenticate()` nạp lại tài khoản và danh sách vai trò từ CSDL ở mỗi request; tài khoản bị khóa bị chặn ngay lập tức. `requireRoles()` ghi `ACCESS_DENIED` vào `audit_log` và trả `403`. | ĐẠT |
| **Phòng chống SQL Injection** | `Database.php` tắt `ATTR_EMULATE_PREPARES` (`false`); toàn bộ điều kiện lọc dùng prepared statement (`?`). `LIMIT`/`OFFSET` được ép kiểu số nguyên và giới hạn `1..100`. | ĐẠT |
| **Phòng chống XSS (Frontend)** | Quét toàn bộ `frontend/src/` không có `dangerouslySetInnerHTML` hay `innerHTML` (0 kết quả). React tự escape khi render JSX. | ĐẠT |
| **Xác thực Webhook thanh toán** | `SimulatedGatewayAdapter::verifySignature()` kiểm tra HMAC-SHA256 bằng `hash_equals()` chống timing attack. | ĐẠT |
| **An toàn tải lên CSV** | `CsvImportService.php` sinh `importId` bằng `bin2hex(random_bytes(16))`, kiểm tra regex `/^[a-f0-9]{32}$/` trước khi đọc file (chống Path Traversal), kiểm tra cột bắt buộc, kiểu dữ liệu, trùng lặp và hạn TTL 30 phút. | ĐẠT |

## 2. Các lỗ hổng phát hiện & biện pháp xử lý

| Mã | Mức độ | Lỗ hổng (OWASP) | Vị trí | Rủi ro | Biện pháp đã/cần thực hiện |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | Cao | A05: Misconfiguration (CORS) | `backend/public/index.php` | `str_starts_with($origin, 'http://localhost')` chấp nhận domain giả mạo `http://localhost.evil.com` kèm cookie. | Dùng regex chặt `^https?://(localhost\|127\.0\.0\.1)(:\d+)?$` + `Vary: Origin`. (Đã vá) |
| **SEC-02** | Trung bình | A07: Auth Failures / Rate Limit | `backend/public/index.php` | Không giới hạn số lần đăng nhập sai hay spam API, dễ bị brute-force. | Bổ sung `RateLimiter` (15 lần login/phút, 240 req API/phút mỗi IP) và security headers (`nosniff`, `DENY`, `Referrer-Policy`). (Đã vá) |
| **SEC-03** | Cao | A01: Broken Access Control (Client Cache) | `MainLayout.tsx`, `QueryProvider.tsx` | Dùng chung máy POS, người sau có thể thấy cache dữ liệu ca/dashboard của người trước sau khi đăng xuất. | Gọi `queryClient.clear()` trong `handleLogout()`, giảm `staleTime` xuống 60s. (Đã vá) |
| **SEC-04** | Trung bình | A03: Injection (CSV Formula) | `AlertAndReportService.php` | Xuất CSV không vô hiệu hóa ô bắt đầu bằng `=`, `+`, `-`, `@`, nguy cơ thực thi công thức độc khi mở trên Excel. | Escape qua `SecurityHelper::sanitizeCsvCell()` và lọc tên file `Content-Disposition`. (Đã vá) |
| **SEC-05** | Trung bình | A02: Cryptographic Failures | `Jwt.php`, `SimulatedGatewayAdapter.php` | Có secret fallback hardcode trong code (`taphoa-dev-secret-key-...`, `taphoa-webhook-hmac-secret-2026`); `APP_COOKIE_SECURE` mặc định `false`. | Chấp nhận cho môi trường dev/XAMPP; khuyến nghị báo lỗi khởi động nếu thiếu `.env` khi `APP_ENV=production` và bật `APP_COOKIE_SECURE=true` dưới HTTPS. |
| **SEC-06** | Thấp | A05: Exposure of Files | `backend/public/.htaccess` | Chưa có rule chặn truy cập `.env`, `.sql`, `.md`, `.log` ở thư mục triển khai gốc. | Bổ sung `<FilesMatch>` chặn file nhạy cảm khi triển khai lên Apache XAMPP. |
| **SEC-07** | Thông tin | A07: User Enumeration | `AuthService.php` | Phân biệt `403 ACCOUNT_LOCKED` và `401 BAD_CREDENTIALS`. | Giữ theo yêu cầu nghiệp vụ (AC6.4), bù đắp bằng Rate Limiter ở `/auth/login`. |

## 3. Kế hoạch kiểm thử bảo mật tự động (Chạy bằng script)
Lệnh thực thi trên XAMPP đang chạy:
```bash
php backend/tests/perf_and_security_test.php --base=http://localhost/taphoa/api/v1 --user=owner --pass=Owner@123 --requests=40
```
