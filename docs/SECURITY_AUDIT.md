# Rà soát kiểm soát bảo mật ngày 27/12/2026

> **Cập nhật v4 ngày 27/12/2026.** Xem [báo cáo v4](UI_V4.md) về quyền POS, giảm giá, phân bổ lô, chi tiết đơn, 16 ca giao diện bổ sung và 15 ca PHP cần chạy trên XAMPP. Các kết quả bên dưới thuộc lần rà soát trước.


Kết quả giới hạn ở mã nguồn cung cấp và kiểm thử frontend ngoại tuyến. Chưa có xác nhận từ Apache, PHP, MariaDB hoặc bên thanh toán.

- F03, F05–07 kiểm tra điều hướng thu ngân, giới hạn vai trò và xóa dữ liệu truy vấn sau đăng xuất thành công. Xác thực và phân quyền API cần kiểm tra riêng. F04 ghi lại xung đột tài liệu về quyền POS.
- Bản test đã có kiểm tra Origin, header API, giới hạn theo IP, lọc dữ liệu CSV và các kiểm tra vai trò. Rà soát mã không chứng minh mọi yêu cầu đã được bảo vệ. Cần kiểm tra phạm vi từng ca và đơn theo tài khoản, giới hạn khi thư mục không ghi được, thời điểm phiên hết hạn và xuất CSV thực tế.
- Đề xuất bổ sung quy tắc Apache trong deploy-xampp.ps1, dùng Env cho cờ giới hạn, thêm kiểm thử riêng trong backend/tests/cache_security_unit.php và kiểm tra cụ thể giá trị bốn header. Cần xác nhận Apache cho phép áp dụng .htaccess. Không dùng gói CI cũ làm bản triển khai thật.
- Chỉ chạy bản này trong môi trường demo cục bộ. Còn giá trị bí mật mẫu và bộ giả lập thanh toán. Trước khi triển khai thật cần tách khỏi thư mục công khai, loại dữ liệu demo, cấm dùng khóa mặc định, đặt khóa riêng, bật HTTPS và cookie Secure. Không đưa thông tin đăng nhập hay cookie vào báo cáo.
- Hướng dẫn tham chiếu [OWASP Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [OWASP Secrets Management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html) và [MDN Cache-Control](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control).
