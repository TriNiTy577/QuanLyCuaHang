# Báo cáo chỉnh sửa và kiểm thử lại ngày 27/12/2026

> **Cập nhật v4 ngày 27/12/2026.** Xem [báo cáo v4](UI_V4.md) về quyền POS, giảm giá, phân bổ lô, chi tiết đơn, 16 ca giao diện bổ sung và 15 ca PHP cần chạy trên XAMPP. Các kết quả bên dưới thuộc lần rà soát trước.


Bản đối chiếu là RAR do nhóm gửi. Tệp này ghi phần sửa bổ sung trong bản đề xuất. Bản báo cáo do nhóm lập nằm ở lich-su. Mã F thuộc 32 ca kiểm thử thành phần React với API mô phỏng. Không dùng kết quả F để chứng nhận PHP, MariaDB hoặc giao dịch ngân hàng.

| Điểm kiểm tra | Bản test | Bản đề xuất | Đối chiếu |
|---|---|---|---|
| Giữ tiền mặt sau đơn QR | Còn 50.000đ, F9 đơn sau gửi luôn số cũ | Xóa ô tiền khi hoàn tất và bắt đầu đơn mới | F27, F32 đạt |
| Hủy QR thành công và đổi tiền mặt | Giữ được giỏ nháp | Giữ giỏ khi về DRAFT | F20–21 đạt cả hai |
| QR chờ duyệt, hết hạn, hủy lỗi | Vẫn sửa được đơn cũ hoặc đóng mất hộp thoại | Dọn đơn đã kết thúc hoặc chuyển xử lý, lỗi hủy giữ hộp thoại và báo lỗi | F22–25 đạt |
| Bấm F9 liên tiếp | Hai yêu cầu trong lúc chờ | Khóa thao tác tới khi xử lý xong | F26 đạt |
| Tiêu điểm | Ô quét chưa sẵn sàng sau khi ca tải xong | Đặt tiêu điểm khi ca đã mở | F10 đạt |
| Tồn kho | Trống tổng tồn, dùng ngưỡng 7 ngày | Cộng số lượng lô, truyền ngưỡng của nhóm | F30–31 đạt |
| Cache FE | Hai truy vấn cùng 60 giây | Gán mặc định theo nhóm truy vấn 300, 60 và 15 giây | F29 đạt |
| Màu giao diện | Thiếu 2 lớp CSS mà BUG-04 ghi đã sửa | Khai báo lại và bỏ biến màu trùng | Tailwind đã sinh đủ hai lớp |
| Quyền POS | Tài liệu thiết kế mâu thuẫn với API | Giữ chính sách yêu cầu CASHIER và đồng bộ kiểm tra phía FE | F04 còn khác thiết kế |
| SKU | Khi chặn giá âm đã mất kiểm tra tên, đơn vị và tồn tối thiểu | Khôi phục điều kiện và bổ sung kiểm thử PHP | Chờ PHP |
| Cache BE | Ba route trùng và cờ đọc qua getenv | Một bộ route, dùng Env, BYPASS khi tắt, revalidate ngay | Chờ XAMPP |
| Đo HTTP | Số liệu có thể gồm cả lỗi | Đếm HTTP, kiểm tra cấu trúc, báo lỗi và trả mã thoát | Chờ XAMPP |
| Đường dẫn khi tải lại trang con | Tài nguyên tương đối trong dist | Build với gốc /taphoa/ | Chờ build và thử tải lại |

Hai lượt đều đạt 98/98 ca hàm qua node:test và expect của Vitest. Trong 32 ca bổ sung, bản test đạt 21, bản đề xuất đạt 31. Kịch bản, log và số liệu thô nằm trong qa. Giao diện chưa có đầy đủ bảng thao tác nhanh và danh mục thu gọn như mục 4.1 của tài liệu thiết kế.
