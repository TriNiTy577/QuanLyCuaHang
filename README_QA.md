# TapHoa POS, bản sửa đề xuất ngày 27/12/2026

Gói mã nguồn dựa trên bản test, chỉ dùng cho demo nội bộ. Hai tệp gốc gửi lên được giữ nguyên. Gói không kèm node_modules của Windows hay dist cũ. Sau khi giải nén, mở PowerShell ở thư mục có tệp này, bên ngoài htdocs.

## Bản v4

Xem [kết quả và cách thử v4](docs/UI_V4.md) trước các ghi chú lịch sử. Gói chạy thử có CHAY_TAT_CA.bat và KIEM_THU.bat. Gói chia commit chỉ chứa mã dự án. Khi cập nhật hệ thống có sẵn phải áp dụng V3__order_discount.sql qua database/migrate.php. Không dùng --fresh.

Bộ hiện tại đạt 32/32 ca F, 16/16 ca D mới, 43/43 ca giao diện U, V, P và 99/99 ca hàm. Kết quả dùng React, jsdom và dữ liệu mô phỏng. Bộ tích hợp backend/tests/pos_v4.php tạo một CSDL cục bộ tạm thời, tự xóa sau khi kiểm tra. Chỉ chạy khi có quyền tạo và xóa CSDL thử. Xem cách đo trong báo cáo v4.

## Cập nhật 3.1

Xem [Bố cục quầy và chín kịch bản mới](docs/UI_V3_1.md). Phần này cập nhật số sản phẩm mỗi trang, cách hiển thị giỏ trống và kết quả hồi quy.

## Cập nhật giao diện lần 3

Xem [Báo cáo v3 và cách thử](docs/UI_V3.md) để kiểm tra quầy bán hàng, giỏ treo, thu tiền, tổng quan và báo cáo. Phần này có thêm 16 kịch bản và kết quả chạy lại các bộ kiểm thử trước.

## Cập nhật giao diện lần 2

Xem [Báo cáo điều chỉnh giao diện](docs/UI_V2.md) để đối chiếu 20 ảnh với mã đã sửa, 18 ca mới, 32 ca hồi quy và các bước chạy lại trên XAMPP. Kết quả dưới đây mô tả lần rà soát trước khi chỉnh UI lần 2.

## Lịch sử trước v4

- Xem docs/BUG_FIX_REPORT.md và qa/KET_QUA_32_CA.csv. Hai lượt kiểm tra thành phần dùng cùng mã F01 đến F32. Bản test đạt 21/32, bản đề xuất đạt 31/32. F04 đã được xử lý ở v4.
- qa/results/test.json và proposed.json chứa chi tiết từng ca cùng 40 mẫu tìm kiếm mỗi bản. Hai tệp log là 98 ca kiểm tra hàm chạy qua Node. Các thao tác bằng React Testing Library và jsdom dùng bộ giả lập Axios trong bộ nhớ. Không có giao dịch thật.
- docs/TEST_SCENARIOS.md theo dõi riêng 32 kịch bản TC của nhóm. docs/SECURITY_AUDIT.md ghi phạm vi rà soát. docs/lich-su giữ tài liệu cũ để tra cứu.
- Phần PHP, Apache, MariaDB và build Vite chưa được chạy trong lần rà soát. Bản nguồn chỉ nên dùng để chạy kiểm thử tiếp. Không dùng kết quả demo để chứng nhận an toàn khi triển khai thật.

## 1. Kiểm tra frontend trên Windows

Dùng Node 24 và npm. Chạy theo thứ tự, xử lý lỗi trước khi tiếp tục. Lệnh npm ci thay thế thư mục thư viện trong bản vừa giải nén.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd test
npm.cmd run build
node --test-reporter=spec ..\qa\unit.mjs
node ..\qa\check.cjs
node ..\qa\check.cjs --ui-v2
node ..\qa\check.cjs --ui-v3
node ..\qa\check.cjs --picker
node ..\qa\check.cjs --v4
Set-Location ..
```

Lệnh unit.mjs thay bộ chạy describe và it bằng node:test, giữ expect của Vitest. Lệnh check.cjs sinh frontend/component-results.json và trả mã 1 nếu còn tiêu chí chưa đạt, mã 2 nếu bộ thử gặp lỗi. Sucrase được cài cùng Tailwind trong tệp khóa hiện tại. Khi tái hiện trên RAR, chép riêng qa sang bản sao của RAR và chạy trong thư mục frontend ở bản sao.

## 2. Phần PHP và MariaDB

Dùng XAMPP cục bộ riêng cho thử nghiệm với PHP 8, pdo_mysql, mbstring và curl. Bật Apache và MySQL. Tránh ghi đè bất kỳ thư mục hoặc cơ sở dữ liệu đang sử dụng. Script triển khai dùng đường dẫn mặc định /taphoa, chạy migration và seed demo. Script run_tests.php xóa rồi tạo lại CSDL taphoa_pos_test. Chỉ thực hiện bước đó khi CSDL thử nghiệm này có thể xóa. Không dùng -FreshDb trên CSDL có dữ liệu cần giữ.

```powershell
$php = 'C:\xampp\php\php.exe'
Get-ChildItem backend,database,sample-data,payment-simulator -Filter *.php -Recurse | ForEach-Object { & $php -l $_.FullName }
& $php backend\tests\cache_security_unit.php
& $php backend\tests\run_tests.php | Tee-Object -FilePath qa\backend.log
.\deploy-xampp.ps1
```

Kiểm tra 6 ca độc lập, 44 ca trong run_tests và dòng AC15.1. Chỉ tiêu ít nhất 95/100 lần từ lúc gọi payCash tới lúc đọc lại tồn trong 3.000 ms, gồm kiểm tra tồn đúng. Đây là số đo tầng dịch vụ. Với PoC-1, kiểm tra 10 tiến trình mua đơn vị hàng cuối. Sau triển khai hãy dùng thư mục cấu hình của bản đang chạy trong C:\xampp\htdocs\taphoa. Nếu mã nguồn đã thay đổi, phải build lại trước khi triển khai để tránh dùng dist cũ.

## 3. So sánh có và không dùng cache trên HTTP

Giữ nguyên máy, tài khoản demo, dữ liệu, giới hạn tần suất và số yêu cầu. Bắt đầu khi bộ nhớ đệm danh mục trống hoặc đã hết hạn. Có thể đợi hơn 300 giây sau lần ghi cache cuối, không cần xóa dữ liệu. Không đặt biến cùng tên ở Apache nếu muốn dùng .env.

1. Đặt CACHE_ENABLED=false trong C:\xampp\htdocs\taphoa\.env và chạy lệnh dưới. Xác nhận 40 BYPASS cho danh mục. Nếu không thấy BYPASS, dừng so sánh và kiểm tra cấu hình.
2. Đổi thành CACHE_ENABLED=true, giữ RATE_LIMIT_ENABLED=true và đợi ít nhất 61 giây giữa hai lần đo. Đổi tệp đầu ra từ off.log thành on.log rồi chạy lại. Kỳ vọng 1 MISS, 39 HIT nếu ban đầu trống. Nếu 40 HIT, đánh dấu lượt đã làm nóng.
3. Kiểm tra 40/40 phản hồi 200 có dữ liệu hợp lệ mỗi endpoint, ETag danh mục trả 304 trong yêu cầu riêng. Báo cáo cả lỗi và độ trễ. Dữ liệu tồn của /skus thay đổi theo giao dịch nên giữ làm đối chứng không cache file. Không tính lần 304 vào 40 mẫu. Tệp qa/DO_HTTP.csv dùng để ghi số thực.

```powershell
& $php backend\tests\perf_and_security_test.php --requests=40 | Tee-Object -FilePath qa\off.log
```

Chỉ dùng tài khoản giả lập và máy chủ localhost. Kiểm tra đúng trạng thái trên giao diện thật khi đăng xuất, hủy QR, chuyển tiền mặt và đóng ca. Không đưa khóa, cookie hoặc dữ liệu khách hàng vào log. Apache phải cho phép các quy tắc .htaccess. Giữ hệ thống trên mạng thử nghiệm riêng và tắt trình giả lập khi không dùng.
