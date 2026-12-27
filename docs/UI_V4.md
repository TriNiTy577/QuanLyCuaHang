# TapHoa POS v4 · Báo cáo chỉnh sửa và kiểm thử

Ngày 27/12/2026. Phạm vi gồm bán hàng, ca làm việc, lô xuất, hóa đơn và công cụ kiểm thử trên XAMPP. Bản này giữ cách phân trang sản phẩm của v3.1.

## Kết quả hiện có

Đã chạy lại 190 phép kiểm tra frontend trên Node.js 24 với jsdom, React Testing Library, Axios mô phỏng và node:test. Tất cả đều đạt. Con số này gồm 99 ca hàm và 91 ca thành phần. Các phép thử chưa xác nhận hoạt động của máy chủ hoặc thiết bị thật.

| Bộ kiểm tra | Đạt | Minh chứng trong qa/results |
| --- | ---: | --- |
| Hàm chuyển đổi dữ liệu, định dạng, phân quyền | 99/99 | v4-unit.log |
| F01–F32, đăng nhập, quyền, quầy, QR và cache | 32/32 | v4-regression.json |
| U01–U18, giao diện quản trị và bán hàng | 18/18 | v4-v2.json |
| V01–V16, tiền mặt, giỏ treo và kho | 16/16 | v4-v3.json |
| P01–P09, lưới hàng và trạng thái giỏ | 9/9 | v4-picker.json |
| D01–D16, thay đổi mới ở v4 | 16/16 | v4-pos.json |

Bộ F đạt 21/32 trên bản test ban đầu, 31/32 ở v3.1 và 32/32 trên v4. Tiêu chí F04 vẫn yêu cầu OWNER mở được quầy. F05 vẫn yêu cầu từ chối tài khoản chỉ có WAREHOUSE.

### Đo cache giao diện

F28 nhập 20 từ khóa khác nhau rồi lặp lại cùng thứ tự trong một phút. Thời gian tính từ thay đổi ô nhập tới khi kết quả xuất hiện trong jsdom, bao gồm khoảng chờ gõ 180 ms và thời gian kiểm tra DOM. Không có mạng thực trong phép đo.

| Lượt | Số từ khóa | Lần gọi bộ mô phỏng SKU | Trung bình | P95 |
| --- | ---: | ---: | ---: | ---: |
| Đầu tiên | 20 | 20 | 227,8 ms | 238,6 ms |
| Lặp lại | 20 | 0 | 212,1 ms | 218,1 ms |

Lượt lặp tránh được 20 lần gọi. F19 kiểm tra đọc lại tồn sau thanh toán. F29 xác nhận thời gian làm mới danh mục là 300 giây và ca hiện tại là 15 giây. Dữ liệu thô nằm trong trường bench của v4-regression.json.

## Lỗi và thay đổi

| Hiện tượng | Cách xử lý | Ca liên quan |
| --- | --- | --- |
| Chủ cửa hàng không vào được quầy | Đồng bộ menu, route, quyền, API ca và API đơn. Giữ trang Tổng quan khi chủ đăng nhập. Cho phép đóng hộp mở ca và rời quầy, khóa bán cho đến khi có ca | F04, F05, F08–09, D01, D16 |
| Đơn của người khác có thể bị thao tác theo mã | Kiểm tra người phụ trách và tình trạng ca trước khi sửa giỏ, hủy đơn nháp, giảm giá, thu tiền hoặc tạo QR. Chủ xem được đơn ca khác để quản lý | D13, B02, B15 |
| Thiếu giảm giá | Lưu số tiền giảm trên đơn nháp, khóa bản ghi, tính lại khi thu tiền mặt hoặc tạo QR, ghi nhật ký, hiển thị trên hóa đơn | D03–12, B03–13 |
| Khó kiểm tra lô FEFO | Hiển thị số lô, lượng và HSD dự kiến ở giỏ. Khi đơn đã trả, đọc các lô thực xuất từ lịch sử kho. Tải lô và lượng giữ QR theo danh sách SKU | D02, D14, B01, B07 |
| Lịch sử ca đọc sai mã, số tiền và phương thức | Dùng order_id, total_amount, payment_method. Mở chi tiết theo mã thật | D13 |
| Chi tiết đơn từng hiển thị sẵn PAID | Tải dữ liệu theo đơn, hiển thị đúng trạng thái, cho in đơn đã trả, hiển thị giảm và tiền thừa | D14–15 |
| Kết quả máy chủ khó lưu lại | Tạo bộ chạy kiểm thử riêng, xuất tệp văn bản, CSV và JSON theo lần chạy | Cần chạy trên XAMPP |

### Quy ước nghiệp vụ áp dụng

- Chủ cửa hàng và thu ngân tự mở, đóng và bán trong ca của mình. Chủ vẫn xem và duyệt ca, xử lý ngoại lệ QR. Hệ thống chưa tách vai trò người duyệt riêng cho ca của chính chủ.
- Mức giảm là số nguyên đồng cho cả đơn, từ 0 tới thấp hơn tạm tính. Nhập 0 để bỏ giảm. Cả hai vai trò bán hàng đều được áp dụng. Chưa đặt hạn mức theo nhân viên hoặc bước xin duyệt riêng.
- Treo giỏ và hủy QR để chuyển tiền mặt giữ mức giảm. Thêm, sửa số lượng hoặc xóa mặt hàng đưa mức giảm về 0 và yêu cầu kiểm tra lại. Giá từng dòng đã chốt được giữ nguyên.
- Số tiền phải thu được tính trên máy chủ. Nếu tổng đã thay đổi kể từ lúc mở giỏ, POS báo lỗi để người bán mở lại giỏ. Đơn đã thanh toán không được chỉnh sửa.
- Lô dự kiến không giữ hàng. Tồn đã hết hạn bị loại trừ. QR giữ theo số lượng SKU. Khi bán, máy chủ kiểm tra lại tồn và ưu tiên lô gần hết hạn, sau đó đến lô không HSD. Lô trùng hạn được sắp theo mã tăng dần.

## Chạy thử trên Windows

1. Kết thúc giao dịch đang thực hiện, đóng tab cũ và sao lưu taphoa_pos_qa nếu cần giữ dữ liệu quan trọng. Giải nén TapHoa_POS_v4.zip ra thư mục riêng. Dùng lại XAMPP đang có.
2. Chạy CHAY_TAT_CA.bat để dựng lại giao diện và cập nhật API. Bản v4 có migration V3__order_discount.sql thêm cột discount_amount mặc định 0 cho đơn cũ. Bộ chạy nhận diện cơ sở dữ liệu QA trước đó và giữ dữ liệu. Không dùng --fresh hoặc -FreshDb.
3. Muốn cài và kiểm thử trong cùng lượt, chọn KIEM_THU.bat thay bước 2. Lệnh này gọi CHAY_TAT_CA.bat --qa. Cần PHP 8+, pdo_mysql, mbstring và curl. Dùng đường dẫn in ở bước 6 để mở quầy. Nếu cần nhấn Ctrl+F5.
4. Đọc ket-qua/<lần chạy>/bao-cao.txt, hieu-nang.csv và ket-qua.json. Lỗi ở bước cài trước khi chạy bộ thử sẽ xuất hiện trong cửa sổ BAT. Chạy lại sau hơn 60 giây nếu máy chủ báo 429.
5. Bản Git dùng database/migrate.php trên đúng CSDL được cấu hình trước khi phục vụ API mới. Trong thư mục dự án, sau khi cài thư viện, xem README_QA.md để chạy lại các bộ frontend. Bản Git không chứa hai BAT dùng riêng cho gói chạy thử.

### Kịch bản thử nhanh với dữ liệu của quầy

| Thao tác | Kết quả cần thấy |
| --- | --- |
| Đăng nhập owner, vào Bán hàng (POS), thử hủy hộp mở ca | Có thể quay lại Tổng quan. Quầy chưa cho quét sản phẩm |
| Mở ca của mình, thêm chổi 35.000 đ và gạo 150.000 đ | Tạm tính 185.000 đ nếu chưa đổi giá mẫu |
| Giảm 10.000 đ rồi treo giỏ, xem chi tiết và mở lại | Giữ tổng 175.000 đ. Nếu tăng số lượng thì mức giảm cũ được bỏ |
| Với giỏ 175.000 đ, nhập 200.000 đ, bấm F9 một lần | Trả lại 25.000 đ. Vào ca xem chi tiết đơn và in lại |
| Dùng đơn mới, giảm giá và chọn QR | Mã hiển thị số tiền sau giảm. Chỉ dùng trình giả lập, không chuyển tiền thật |
| Mở thử bằng warehouse | Không có quyền bán hàng. Dùng multi có cả thu ngân và kho để đối chiếu |

Thao tác thanh toán thủ công làm thay đổi dữ liệu QA. Bộ thử PHP bên dưới dùng dữ liệu mẫu riêng cho những ca có giao dịch bán.

## Phạm vi cần xác nhận trên máy chủ

Chưa có kết quả PHP, MariaDB, Apache hay HTTP thật lúc đóng gói. Không dùng các số đo giao diện làm thời gian trả lời API. Khi chạy KIEM_THU.bat, chương trình thực hiện ba nhóm.

1. cache_security_unit.php kiểm tra tái sử dụng, vô hiệu hóa theo nhóm, tắt cache, kiểm soát Origin, xuất CSV và giới hạn tần suất.
2. pos_v4.php tạo CSDL cục bộ mới với tên ngẫu nhiên taphoa_test_v4_…, dùng các migration và dữ liệu mẫu của dự án. Bộ thử chỉ đăng ký xóa CSDL tạm sau khi tạo thành công. Tài khoản thử cần quyền CREATE và DROP trên CSDL tạm. Nếu cưỡng bức dừng tiến trình, có thể còn CSDL tạm. Bộ thử không gọi run_tests.php. Hai phép đo CLI cùng đọc danh mục 40 lượt với cache tắt và bật, ghi số lần gọi CSDL, trung bình và P95. Mong đợi 40 và 1 lượt gọi CSDL. Đây là thời gian tại dịch vụ PHP, không gồm HTTP.
3. perf_and_security_test.php dùng Apache trên máy cục bộ, kiểm tra 401, CORS, các tiêu đề phản hồi và đăng nhập tài khoản owner mẫu. Sau đó đo tuần tự 40 lượt danh mục và 40 lượt SKU, ghi yêu cầu hợp lệ, tốc độ, trung bình, P95, trạng thái cache và kiểm tra 304 với ETag danh mục. Nếu mật khẩu demo đã đổi, phần HTTP dừng tại đăng nhập. Kết quả PASS xác nhận các tiêu chí chức năng này, không chứng nhận chịu tải đồng thời hoặc an toàn triển khai thực tế.

| Ca PHP | Điều kiện đạt | Trạng thái khi đóng gói |
| --- | --- | --- |
| B01, B07 | Mua 6 hộp sữa, dự kiến và xuất thật lần lượt 5 và 1. Đơn 192.000 đ giảm 12.000 đ, nhận 200.000 đ, trả 20.000 đ | Chưa chạy |
| B02, B15 | Chặn đọc, sửa và trả đơn của người khác. Chủ và thu ngân có quyền POS, tài khoản kho bị chặn | Chưa chạy |
| B03–06, B08 | Chặn giảm âm hoặc bằng tổng, có nhật ký, từ chối tổng cũ, thiếu tiền, sửa đơn đã trả | Chưa chạy |
| B09–12 | Sửa giỏ đặt lại mức giảm, QR 65.000 đ, hủy giữ giảm, gửi sự kiện trùng chỉ xuất kho một lần | Chưa chạy |
| B13–14 | Tổng thu 245.000 đ gồm 180.000 đ tiền mặt và 65.000 đ QR. Mở ca 1.000.000 đ, đếm 1.180.000 đ không lệch | Chưa chạy |

Đã kiểm tra cú pháp và chuyển đổi 101 tệp TS/TSX, tạo CSS Tailwind, kiểm tra cú pháp JavaScript nhúng trong BAT và thử bộ xuất báo cáo bằng dữ liệu mô phỏng. Kiểm tra phụ trên SQLite xác nhận logic một số câu truy vấn lô, giữ tồn và tính tổng với dữ liệu mẫu. Môi trường Linux thiếu gói TypeScript và Rolldown tương ứng trong bộ thư viện Windows. Cần xác nhận kiểu, bản dựng Vite, bố cục thực tế, máy in, camera và kết quả backend trên máy đích.
