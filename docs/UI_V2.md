# TapHoa POS · Báo cáo điều chỉnh giao diện

Ngày 27/12/2026 · Phiên bản 2 · Đối chiếu 20 ảnh màn hình máy tính với DESIGN_SYSTEM.md, mục 2–6.

## Phạm vi và kết quả

Các thay đổi tập trung vào phần giao diện và kiểm thử. Giữ nguyên API, cấu trúc cơ sở dữ liệu, logic tính tiền và quyền trên máy chủ. Số liệu trên màn hình lấy từ API hiện có. Môi trường thử dùng Windows và XAMPP có hướng dẫn riêng trong CHAY_THU.txt của gói chạy thử.

| Màn hình | Vấn đề quan sát được | Điều chỉnh và cách xác nhận |
| --- | --- | --- |
| Điều hướng và đăng nhập | Menu phải cuộn ở độ cao trong ảnh. Biểu mẫu đăng nhập có hai lớp khoảng đệm lớn. | Menu rộng 216 px ở kích thước CSS, giảm khoảng cách dọc khi màn hình thấp. Kiểm tra ở mức thu phóng 100% và 125%. Menu vẫn cuộn khi cần. Đăng nhập dùng một lớp đệm, nhãn lỗi và tiêu điểm rõ. |
| Tổng quan | Nhiều khối số 0 cùng kiểu, thiếu tên hàng cần xử lý. | Gộp doanh thu, tiền mặt, QR và số đơn vào một hàng. Xem từng ngày bằng chuột hoặc phím Tab, ưu tiên lô hết hạn và việc còn tồn. Kiểm tra cả ngày chưa có đơn và ngày có giao dịch. |
| Danh mục, sản phẩm và người dùng | Ảnh sản phẩm chỉ thấy trọn khoảng bốn dòng. Nút thay giá và sửa xếp dọc. | Hàng bảng mặc định 48 px, tiêu đề 40 px, các nút sản phẩm cùng dòng. Tên dài có thể làm tăng chiều cao. Khi đổi bộ lọc sản phẩm, danh sách quay về trang 1. |
| Kho | Một lon nước ngọt dưới mức tối thiểu vẫn gắn nhãn “An toàn”. Hàng tồn 0 cũng hiện như vậy. | Cột có sẵn nêu tình trạng tồn thấp cho vai trò được xem cảnh báo. Cột hạn sử dụng phân biệt hàng còn hạn, cận hạn, hết hạn và không còn hàng. Sản phẩm so với ngưỡng hiệu lực do máy chủ cung cấp. |
| Ca, tem giá, đối chiếu QR, điều chỉnh kho, báo cáo và nhật ký | Dòng mô tả có mã yêu cầu, thuật ngữ lập trình và cách viết Anh–Việt lẫn nhau. | Thay bằng chỉ dẫn nghiệp vụ, ghi rõ nút mô phỏng, chọn nhanh tiền đầu ca. Báo cáo dùng ngày tại máy quầy và đánh dấu khoảng thời gian đang chọn. |
| Bán hàng | Khu thanh toán tách khỏi giỏ. Thông báo thanh toán che nút phía dưới. | Bố cục 70/30 khi đủ chiều rộng. Quét, chọn hàng, giỏ và thanh toán cùng bên trái. Bên phải có thao tác, hàng bán nhiều trong phiên và danh mục. Dưới 1024 px dùng nút mở bảng thao tác. Thông báo chuyển lên giữa phía trên. |
| QR | Nền hộp thoại quá tối, nút đóng khi đang chờ không có hiệu lực. | Giảm độ tối. Khi chờ tiền, dùng Hủy QR hoặc Đổi sang tiền mặt. Khi đã có kết quả mới cho đóng. Giữ giỏ nếu hủy QR thành công. |

## Kết quả kiểm thử

Các lần chạy dùng Node.js 24.24.0, bộ thư viện của dự án, React Testing Library và jsdom. Bộ kiểm thử thành phần thay API bằng dữ liệu mô phỏng. Kết quả chỉ chứng minh hành vi trong môi trường này.

| Bộ kiểm thử | Kết quả | Minh chứng trong qa/results |
| --- | --- | --- |
| Hàm xử lý và quyền | 98/98 đạt | ui-v2-unit.log |
| Hồi quy F01–F32 | 31/32 đạt | ui-v2-regression.json |
| Giao diện U01–U18 | 18/18 đạt | ui-v2.json |
| Tìm 20 từ khóa rồi lặp lại trong một phút | 20 yêu cầu lần đầu, 0 yêu cầu khi lặp lại | F28 và phần bench |
| Kiểm tra mã và CSS | Đọc cú pháp 99 tệp TS/TSX bằng Babel và Sucrase. Tailwind tạo CSS thành công. | Chưa kiểm tra kiểu TypeScript và bản dựng Vite hoàn chỉnh |

Lần chạy đầu của F23 tìm thấy chữ “Đóng” ở nút đóng hộp thoại trước khi phản hồi QR về. Đã ẩn nút không có tác dụng trong lúc chờ. Chạy lại F23 với trạng thái CANCELLED đạt, giỏ trước không còn chỉnh sửa được. U17–U18 mô phỏng hai dòng 35.000 và 150.000 đồng, khách đưa 500.000 đồng, tiền thừa 315.000 đồng và chỉ gửi một yêu cầu thu tiền.

F04 còn khác mục 5 của DESIGN_SYSTEM.md. Tài khoản chỉ có OWNER bị chặn tại /pos. API tạo đơn yêu cầu CASHIER. Giữ kiểm soát quyền hiện có và dùng cashier hoặc multi để thử bán hàng. Nhóm cần thống nhất lại quy định nếu muốn chủ cửa hàng trực tiếp thu tiền.

Máy kiểm tra Linux thiếu gói TypeScript và Rolldown tương ứng vì thư viện đi kèm dành cho Windows. Chưa kiểm tra hiển thị bằng trình duyệt thật, chạy PHP, đo API thật, kiểm tra máy in, camera, khả năng quét QR hay xác nhận an toàn hệ thống trong lần sửa UI này. Các kiểm tra PHP và bảo mật cũ được giữ trong thư mục backend/tests và docs. Thời gian F28 có cả khoảng chờ sau khi gõ, chỉ dùng để đối chiếu số yêu cầu.

## Cách chạy lại

Mở PowerShell tại thư mục frontend có thư viện đã cài đúng phiên bản. Nếu chưa có, chạy npm ci trên bản thử sau khi giải nén. Lệnh kiểm tra F01–F32 trả mã 1 nếu F04 còn khác yêu cầu. Ba lệnh chạy độc lập.

```powershell
node --test-reporter=spec ../qa/unit.mjs
node ../qa/check.cjs
node ../qa/check.cjs --ui-v2
```

Hai tệp component-results.json và ui-v2-results.json sinh trong frontend dùng để đối chiếu với minh chứng. Khi nghiệm thu cần chạy thêm npm run build, npm test và thử trên XAMPP.

## Kịch bản nghiệm thu tại máy quầy

| Bước | Thao tác | Kết quả cần kiểm tra |
| --- | --- | --- |
| 1 | Đăng nhập owner. Vào Tổng quan, Sản phẩm, Tồn kho và Cảnh báo kho. | Đường dẫn xử lý đúng trang. Nước ngọt còn 1, ngưỡng 5 thì cần thêm 4. Hàng hết hạn còn trong kho không cộng vào số có thể bán. Dữ liệu có thể khác nếu đã bán trước đó. |
| 2 | Dùng multi hoặc cashier, mở ca nếu cần. Chọn nhóm hàng, thêm một sản phẩm rồi treo giỏ. Thử F2 và Enter để quét mặt hàng khác. | Nút treo dọn tiền khách đưa. Khi có giỏ hiện tại, cần treo hoặc hoàn tất giỏ trước khi mở giỏ khác. Giỏ treo không giữ tồn. |
| 3 | Mở lại giỏ, thử đơn chổi 35.000 đồng và gạo 150.000 đồng nếu giá chưa đổi. Chọn 500.000 đồng và bấm F9 một lần. | Tổng 185.000 đồng, trả 315.000 đồng. Đơn mới không mang theo tiền cũ. Mở xem trước bản in và kiểm tra hóa đơn. |
| 4 | Tạo giỏ mới, thử QR và hủy, sau đó thử chuyển qua tiền mặt. Dùng trình giả lập khi cần xác nhận QR. | Hủy thành công giữ lại giỏ. Sau khi ghi nhận thanh toán thì không thể sửa đơn cũ. Chỉ thử với trình giả lập, không chuyển tiền thật. |
| 5 | Đăng nhập lại bằng owner và đối chiếu báo cáo, tồn kho, ca và nhật ký sau các thao tác. | Đối chiếu với số trước thử, cộng đúng đơn đã trả và trừ đúng số lượng. Kiểm tra lại trước và sau khi tải lại trang. |
| 6 | Đặt chiều rộng trình duyệt 1366, 1024 và 390 px. Dùng bàn phím và chuột. | Có thể mở menu và bảng thao tác, chọn hàng, nhập tiền, xem bảng bằng cuộn ngang khi cần. Thông báo không che vùng in và hủy đơn. |

## Giới hạn còn lại

- Giỏ treo dùng các đơn nháp có giá trị dương trong 200 đơn gần nhất của ca, theo giới hạn hiện có của API. Kiểm tra lại ca và trạng thái khi mở. Xử lý hết giỏ trước khi kết ca.
- Danh sách bán nhiều tính theo số lượng đã bán từ lúc mở màn hình trong phiên, đặt lại khi rời trang hoặc đổi ca.
- Chưa hỗ trợ giảm giá. Máy chủ chưa có nghiệp vụ xác nhận giảm giá. Việc chọn lô FEFO khi bán vẫn ở máy chủ. API giỏ nháp chưa trả lô phân bổ nên giao diện chỉ mô tả nguyên tắc xuất lô.
- Chiều cao dòng và tỉ lệ cột là thông số bố cục trong mã. Cần kiểm tra trực quan trên máy thật với phông chữ và mức thu phóng đang sử dụng.
