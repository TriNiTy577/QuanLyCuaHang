# TapHoa POS 3.1 • Báo cáo sửa bố cục quầy bán hàng

Ngày 27/12/2026. Phạm vi gồm danh mục, giỏ hàng và các ca kiểm tra liên quan. Hộp thoại tiền mặt, thông báo treo giỏ, API thanh toán, quyền, dữ liệu và cache giữ như v3.

## Vấn đề và cách sửa

Ảnh thử v3 cho thấy cả hai nút thu tiền nằm trong khung. Tuy nhiên, danh mục tám ô bị giới hạn chiều cao, chỉ lộ một phần hàng thứ hai và có cả phân trang lẫn cuộn dọc. Hướng dẫn khi giỏ trống nằm trong ô bảng bên dưới hàng tiêu đề, dẫn tới thanh cuộn ngay cả khi chưa có hàng.

- Danh mục chuyển sang phân trang theo số cột và chiều cao khung nhìn. Không đặt chiều cao tối đa cho lưới sản phẩm. Khi thay đổi kích thước, trang mới chứa mặt hàng đầu của trang đang xem. Giỏ và bộ lọc được giữ lại.
- Giỏ trống hiển thị thông báo và hướng dẫn trong vùng riêng. Khi thêm hàng, các cột và thao tác trở lại. Bảng có thể cuộn khi danh sách dài. Khi danh mục mở trên máy tính, dòng mẹo phím tắt dưới bảng tạm ẩn để dành chỗ cho hàng.
- Kích thước tính bằng pixel CSS của phần nội dung trình duyệt. Thu phóng và thanh công cụ có thể làm thay đổi số ô.

| Độ rộng | Chiều cao | Số ô tối đa trên trang |
| --- | --- | --- |
| Từ 1280 | Dưới 820 | 4 × 1 |
| Từ 1280 | Từ 820 | 4 × 2 |
| 1024–1279 | Dưới 820 | 3 × 1 |
| 1024–1279 | Từ 820 | 3 × 2 |
| 640–1023 | Mọi chiều cao | 3 × 2 |
| Dưới 640 | Mọi chiều cao | 2 × 2 |

## Kiểm thử tự động

Node.js 24.24.0, React Testing Library, jsdom và Axios mô phỏng. Các số liệu dưới đây kiểm tra trạng thái và cấu trúc, không đo vị trí pixel. Tệp minh chứng nằm trong qa/results.

| Bộ | Kết quả | Minh chứng |
| --- | --- | --- |
| P01–P09 | 9/9 | v31-picker.json |
| V01–V16 | 16/16 | v31-v3.json |
| U01–U18 | 18/18 | v31-v2.json |
| F01–F32 | 31/32 | v31-regression.json |
| Hàm và tiện ích | 98/98 | v31-unit.log |

P01–P03 kiểm tra lưới bốn ô, trạng thái giỏ trống và chín mặt hàng qua ba trang. P04–P06 kiểm tra đổi kích thước ở trang cuối, hai hàng trên màn hình cao và ba cột trên màn hình hẹp. P07–P09 thêm hàng, giữ đơn khi chuyển sang kích thước điện thoại rồi xóa dòng cuối. V14 và V15 dùng cửa sổ cao 900 px để tiếp tục thử trang tám ô. F18 kiểm tra nội dung giỏ trống tại vùng giỏ thay vì phụ thuộc vào thẻ bảng đã bỏ.

F04 vẫn ghi nhận tài khoản chỉ có OWNER bị chặn ở POS. Mục 5 của DESIGN_SYSTEM.md khác với yêu cầu CASHIER khi mở ca và tạo đơn tại API. Xem UI_V3.md về giảm giá và lô FEFO. Phiên bản 3.1 không mở thêm quyền.

Đã phân tích cú pháp 99 tệp TS/TSX và tạo CSS bằng Tailwind. Chưa xác nhận bản dựng Vite, kiểu TypeScript, bố cục trong trình duyệt thật hoặc máy chủ PHP và MariaDB trên Windows. Các phép đo HTTP và bảo mật máy chủ cần thực hiện riêng theo README_QA.md.

Chạy lại từ frontend đã cài thư viện. Lệnh cuối trả mã 1 nếu còn F04.

~~~powershell
node ../qa/check.cjs --picker
node ../qa/check.cjs --ui-v3
node ../qa/check.cjs --ui-v2
node --test-reporter=spec ../qa/unit.mjs
node ../qa/check.cjs
~~~

## Kiểm tra trên trình duyệt

Gói thử có tệp KIEM_TRA_BO_CUC.html cạnh BAT. Mở bằng Chrome hoặc Edge. Tệp này đo 10 khung mẫu từ giao diện kết xuất và CSS của v3.1, độc lập với XAMPP. Mục “Xem lại” nêu vùng có khả năng bị tràn. Kết quả áp dụng cho các mẫu trên trình duyệt vừa mở. Tệp chỉ xem, không có thao tác bán hàng. Khi đổi mã nguồn cần thử lại giao diện thật.

1. Dùng CHAY_TAT_CA.bat trong thư mục giải nén của v3.1. Đăng nhập bằng multi hoặc cashier. Mở ca nếu cần.
2. Chọn Tất cả sản phẩm khi giỏ rỗng. Ở mức 100% và 125%, kiểm tra từng hàng sản phẩm trọn vẹn, đọc được lời nhắc và không phải cuộn bên trong giỏ rỗng. Thử Trước và Sau.
3. Chọn một sản phẩm còn hàng. Kiểm tra bảng hiện lại, số lượng và giá đúng. Xóa dòng cuối để kiểm tra trạng thái trống. Nút tiền mặt và QR phải khóa.
4. Thử giỏ nhiều hàng. Kiểm tra vùng bảng cuộn riêng và hai nút thanh toán truy cập được. Trên cửa sổ rất thấp hoặc điện thoại có thể cần cuộn trang.
