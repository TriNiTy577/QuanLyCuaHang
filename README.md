# TapHoa POS, mã nguồn đề xuất sau kiểm thử

**Đọc [README_QA.md](README_QA.md) trước khi chạy.** Phiên bản này chưa được nghiệm thu trên XAMPP. Số liệu trong tài liệu gốc bên dưới chỉ là thông tin lịch sử. Phần ghi kết quả đã chạy nằm trong qa/results. Không chạy lệnh tạo mới CSDL trên dữ liệu cần giữ.

## Hướng dẫn gốc của dự án

Ứng dụng web quản lý cửa hàng tạp hóa quy mô nhỏ (300–500 SKU, 1 quầy thu ngân, 3–4 nhân sự), đáp ứng đầy đủ **22/22 User Stories** (Sprint 1 đến Sprint 5), bao gồm:
- **POS & Thanh toán:** Quét mã vạch (USB/Camera), thanh toán tiền mặt tính tiền thối, thanh toán **QR động VietQR** giữ tồn 5 phút, **Webhook HMAC-SHA256** (PoC-2 + cổng giả lập `payment-simulator/`), xử lý ngoại lệ QR & xác nhận thủ công.
- **Kho & FEFO:** Nhập kho theo đợt/HSD, trừ tồn **FEFO** nguyên tử chống bán âm đồng thời (**PoC-1**), đề xuất & duyệt điều chỉnh tồn, thẻ kho lịch sử nhập/xuất, cảnh báo tồn thấp & sắp hết hạn.
- **Danh mục & Giá:** Quản lý SKU, nhập CSV 300 dòng (xem trước & tách dòng lỗi), đổi giá giữ nguyên giá đơn cũ, quy trình in tem giá & Kho xác nhận đã thay tem.
- **Quản trị & Báo cáo:** Phân quyền RBAC nhiều vai trò tức thì, quản lý ca thu ngân & duyệt chênh lệch, Dashboard thời gian thực, 3 báo cáo (Doanh thu, Đối soát QR, Tồn kho & Hao hụt) xuất **CSV UTF-8 BOM** chuẩn Excel, và **Nhật ký kiểm toán (`AUDIT_LOG`)** chỉ ghi thêm (append-only).

## 1. Yêu cầu môi trường

- **XAMPP** (cài tại `C:\xampp` với Apache, PHP 8.0+ và MariaDB 10.4+).
- **Node.js 24** (chỉ cần khi chỉnh sửa và build lại mã nguồn Frontend).

## 2. Chạy hệ thống trong 3 bước

1. Mở **XAMPP Control Panel** và bấm **Start** cho **Apache** và **MySQL**.
2. Mở PowerShell tại thư mục dự án (`d:\1`) và chạy lệnh triển khai + migration + seed demo:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\deploy-xampp.ps1
   ```
3. Mở trình duyệt Chrome/Edge và truy cập:
   - **Ứng dụng POS & Quản trị:** `http://localhost/taphoa`
   - **Cổng giả lập Webhook QR (PoC-2):** `http://localhost/taphoa/payment-simulator/`

## 3. Tài khoản demo (chỉ dùng cho môi trường demo)

| Tên đăng nhập | Mật khẩu | Vai trò | Trang vào mặc định |
|:---|:---|:---|:---|
| `owner` | `Owner@123` | Chủ cửa hàng | Trang chủ (`/`) |
| `cashier` | `Cashier@123` | Thu ngân | POS (`/pos`) |
| `warehouse` | `Warehouse@123` | Nhân viên kho | Nhập kho (`/goods-receipts`) |
| `multi` | `Multi@123` | Thu ngân + Nhân viên kho | POS (`/pos`, menu gộp 2 vai trò) |

## 4. Cấu trúc dự án

```
d:\QuanLyCuaHang
├── backend/                # REST API PHP 8 (/api/v1) theo mô-đun
│   ├── public/             # Front controller index.php + .htaccess
│   ├── src/                # auth, user, catalog, inventory, sales, payment, shift, report, audit, common
│   ├── storage/imports/    # Bộ đệm phiên xem trước CSV (TTL 30 phút)
│   └── tests/              # 44 test (Unit + Tích hợp MariaDB + PoC-1 + PoC-2 + Sprint 3–5)
├── payment-simulator/      # Mini web giả lập cổng thanh toán gửi Webhook HMAC-SHA256
├── database/
│   ├── migrations/         # V1__erd_v1.sql (19 bảng), V2__seed_base.sql
│   ├── migrate.php         # Công cụ chạy migration tự động
│   └── seed_demo.php       # Nạp dữ liệu demo (FEFO, tồn 1, hết hạn, ngừng bán)
├── frontend/               # React 19 + Vite + TypeScript + Tailwind + Radix UI + @zxing/browser + qrcode
├── sample-data/            # skus_300.csv (5 dòng lỗi), skus_broken_header.csv, script sinh CSV
├── docs/                   # API.md, DECISIONS.md, TRACEABILITY.md, DEMO.md, PROMPT_SPRINT_3_TO_5.md
├── deploy-xampp.ps1        # Script triển khai 1 lệnh sang C:\xampp\htdocs\taphoa
└── .env.example            # Mẫu biến môi trường (không đưa bí mật thật vào Git)
```

## 5. Biến môi trường (`.env`)

Sao chép `.env.example` thành `.env` (script `deploy-xampp.ps1` tự tạo nếu chưa có):

- `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_NAME=taphoa_pos`, `DB_USER=root`, `DB_PASS=`
- `JWT_SECRET`: khóa bí mật ký JWT (HS256, cookie `HttpOnly; SameSite=Strict`, hạn 8 giờ).
- `SHIFT_VARIANCE_THRESHOLD=50000`: ngưỡng chênh lệch quỹ (đồng) yêu cầu Chủ cửa hàng xác nhận.
- `WEBHOOK_SECRET`: khóa bí mật ký/xác thực `X-Webhook-Signature` (HMAC-SHA256).
- `QR_EXPIRE_MINUTES=5`, `QR_BANK_BIN`, `QR_BANK_ACCOUNT`, `QR_ACCOUNT_NAME`: cấu hình sinh mã QR động VietQR.

## 6. Chạy kiểm thử tự động

- **Backend (44 ca cần chạy — Unit + Tích hợp MariaDB thật + PoC-1 10 tiến trình + PoC-2 Webhook + Sprint 3–5):**
  ```powershell
  C:\xampp\php\php.exe backend\tests\run_tests.php
  ```
- **Frontend (98 ca cần chạy bằng Vitest CLI — Vitest):**
  ```powershell
  Set-Location frontend; npm.cmd test
  ```

## 7. Hướng dẫn quét mã vạch & Phím tắt POS

- **Máy quét USB:** đặt con trỏ tại ô quét (phím tắt `F2` ở POS), quét mã — máy tự gửi chuỗi số + `Enter`.
- **Phím tắt POS:** `F2` (tập trung ô quét), `F9` (thanh toán tiền mặt), `Esc` (đóng hộp thoại).
- **Camera điện thoại / webcam:** nhấn nút **Camera** ở POS hoặc Nhập kho và cấp quyền camera (Chrome/Edge trên `localhost` hỗ trợ camera không cần HTTPS).
