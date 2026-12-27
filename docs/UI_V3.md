# TapHoa POS • Báo cáo sửa giao diện và kiểm thử lần 3

Ngày 27/12/2026. Phạm vi gồm sáu ảnh quầy bán hàng và năm ảnh quản trị sau lần chỉnh giao diện thứ hai. Phiên bản này thay đổi mã giao diện, kiểm thử và tài liệu. API, dữ liệu mẫu, cấu trúc cơ sở dữ liệu và phân quyền giữ như v2.

## Những thay đổi cần kiểm tra tại quầy

| Quan sát | Thay đổi | Cách thử và kết quả mong đợi |
| --- | --- | --- |
| Khi chọn Nước giải khát, một sản phẩm chiếm cả khung và hai nút thu tiền bị đẩy xuống dưới. | Nhóm có một sản phẩm hiện theo hàng gọn, kèm giá và lượng có thể bán. Trên máy tính, giỏ hàng dùng chiều cao còn lại. Danh sách sản phẩm và bảng giỏ cuộn riêng. | Đăng nhập bằng tài khoản thu ngân, mở ca, thêm chổi và gạo rồi chọn Nước giải khát. Kiểm tra nút thu tiền và QR ở mức thu phóng 100% và 125%. Chọn Tất cả sản phẩm, thử cuộn, sang trang, đóng danh mục và quét tiếp. |
| Hai giỏ cùng 185.000 ₫ chỉ khác nhau ở mã đơn. | Hiện ngày giờ tạo. Nút Xem hàng chỉ tải giỏ được chọn. Mở giỏ kiểm tra lại mã, ca, trạng thái nháp và mặt hàng. | Treo hai giỏ cùng giá. Xem từng giỏ và kiểm tra đúng mặt hàng, số lượng, thành tiền. Mở một giỏ, kiểm tra tiền khách đưa đã xóa. Giỏ đã được thanh toán ở cửa sổ khác phải bị chặn. |
| Hộp thoại thu tiền lặp lại số tiền và bỏ số đã nhập khi khách đưa thiếu. | Hộp thoại chỉ hiện tổng cần trả một lần. F9 mang số đã nhập sang hộp thoại, báo số tiền còn thiếu và khóa xác nhận khi chưa đủ. | Với đơn 185.000 ₫, nhập 100.000 ₫ rồi nhấn F9. Hộp thoại phải báo thiếu 85.000 ₫. Chọn 500k ngay trong hộp thoại, kiểm tra trả lại 315.000 ₫. Esc giữ giỏ. Chỉ xác nhận khi muốn ghi nhận giao dịch thử. |
| Tên sản phẩm bị lặp vì một mặt hàng vừa hết hạn vừa thiếu tồn. | Nhóm theo mã SKU, giữ các lý do riêng và tổng số cảnh báo. Biểu đồ có ba mốc giá trị, chờ xong dữ liệu tổng quan trước khi vẽ. | Khi có hai cảnh báo sữa chua và một cảnh báo nước ngọt, phải thấy 3 cảnh báo cho 2 mặt hàng. Xem từng ngày để đối chiếu doanh thu với báo cáo. |
| Ngày báo cáo hiện theo ISO, nhãn hạn dùng rơi xuống dòng và màu ca đang mở khác màn hình POS. | Báo cáo theo ngày dùng dd/MM/yyyy. Tên dài xuống dòng bên cạnh nhãn HSD. Tách nhãn tồn thấp khỏi số lượng. Ca đang mở màu xanh lá, chờ duyệt màu vàng, đã đóng màu trung tính. | Thử cả báo cáo theo ngày và theo ca, kiểm tra mã ca giữ nguyên. So sánh ca đang mở ở quầy và trang quản lý ca. |

Giỏ treo gồm giỏ nháp có hàng và tổng tiền dương trong 200 đơn gần nhất của ca hiện tại. Không giữ tồn khi treo. Hai mã khác nhau có thể là hai đơn nháp khác nhau. Giờ tạo là thời điểm tạo đơn, không phải thời điểm treo.

Nếu đã nhập đủ tiền ngay tại quầy, F9 giữ hành vi thu trực tiếp. Thử bằng dữ liệu demo. Trên màn hình hẹp dưới 1024 px, mở nút Thao tác nhanh để xem danh mục. Với cửa sổ rất thấp hoặc chữ phóng to, trang có thể cần cuộn. Kiểm tra thêm bằng giỏ dài, danh mục nhiều hàng và màn hình điện thoại.

## Kết quả trong môi trường kiểm thử

Node.js 24.24.0 chạy kiểm thử hàm và React Testing Library với jsdom, Sucrase, Axios mô phỏng. Không kết nối tiền thật hay dữ liệu trên máy thu ngân.

| Bộ kiểm tra | Kết quả | Tệp trong qa/results |
| --- | --- | --- |
| Hàm và tiện ích | 98/98 đạt | ui-v3-unit.log |
| Hồi quy F01–F32 | 31/32 đạt, còn F04 | ui-v3-regression.json |
| Chạy lại U01–U18 của v2 | 18/18 đạt | ui-v3-recheck.json |
| Kịch bản mới V01–V16 | 16/16 đạt | ui-v3.json |

Lần chạy trung gian của V02 ghi nhận đỉnh biểu đồ là 90.500 ₫ trong lúc chờ tổng quan trả về 185.000 ₫. Đã đồng bộ việc hiển thị hai nguồn dữ liệu, mô phỏng tổng quan về chậm 80 ms và chạy lại hai lần liên tiếp. Đỉnh 185.000 ₫, giữa 92.500 ₫ và đáy 0 ₫ đều đúng.

F28 mô phỏng tìm 20 từ khóa hai lượt trong một phút. Lượt đầu có 20 yêu cầu, lượt lặp có 0 yêu cầu mới. Số đo gồm cả thời gian chờ nhập, xử lý giao diện và môi trường giả lập. Chi tiết từng mẫu nằm ở mục bench của tệp hồi quy. Đo API thật trên XAMPP bằng tùy chọn --qa theo hướng dẫn của gói chạy thử. Ghi riêng kết quả khi bật và tắt cache vào qa/DO_HTTP.csv.

Đã kiểm tra cú pháp 99 tệp TS/TSX qua Babel và Sucrase, tạo CSS bằng Tailwind. jsdom chỉ kiểm tra cấu trúc và thao tác. Chưa xác nhận vị trí điểm ảnh trong trình duyệt, bản dựng Vite, kiểu TypeScript, PHP, MariaDB, hiệu năng HTTP hay kiểm thử bảo mật máy chủ ở lần này. Chi tiết phạm vi trước đây có trong SECURITY_AUDIT.md và TEST_SCENARIOS.md.

## Những điểm còn khác DESIGN_SYSTEM.md

- F04 còn thất bại. Mục 5 cho phép OWNER vào POS, trong khi mở ca và tạo đơn trên máy chủ yêu cầu CASHIER. Bản v3 giữ nguyên quyền. Dùng cashier hoặc multi để thử. Nhóm cần thống nhất quy tắc nghiệp vụ trước khi thay đổi quyền hai phía.
- Mục 4.1 đề cập giảm giá và hiển thị lô FEFO. Chưa có chức năng giảm giá được máy chủ xác nhận. Lô do máy chủ phân bổ khi bán, API của giỏ nháp chưa trả chi tiết lô.
- Giỏ nháp cũ có thể nằm ngoài giới hạn 200 đơn. Ở trang tổng quan, phần tóm tắt hiển thị tối đa sáu mặt hàng và ba cảnh báo mỗi mặt hàng. Xem tất cả dẫn tới danh sách đầy đủ.

## Chạy lại từ thư mục frontend có đủ thư viện

~~~powershell
node --test-reporter=spec ../qa/unit.mjs
node ../qa/check.cjs --ui-v3
node ../qa/check.cjs --ui-v2
node ../qa/check.cjs
~~~

Lệnh cuối trả mã thoát 1 nếu còn F04. Đối chiếu từng kết quả trong component-results.json, ui-v2-results.json và ui-v3-results.json tại thư mục frontend. Bản chạy thử dùng BAT có thể cài thư viện ở thư mục riêng của XAMPP. Khi chạy kiểm thử từ mã nguồn, cài thư viện bằng npm ci trong frontend nếu chưa có node_modules.
