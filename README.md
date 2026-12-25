# Hệ thống Quản lý Cửa hàng Tạp hóa (TapHoa POS) — Hoàn chỉnh Sprint 1–5 (XAMPP)

Ứng dụng web quản lý cửa hàng tạp hóa quy mô nhỏ (300–500 SKU, 1 quầy thu ngân, 3–4 nhân sự), đáp ứng đầy đủ **22/22 User Stories** (Sprint 1 đến Sprint 5), bao gồm:
- **POS & Thanh toán:** Quét mã vạch (USB / Camera HD / Tải ảnh hoặc `Ctrl+V`), thanh toán tiền mặt tính tiền thối, thanh toán **QR động VietQR** giữ tồn 5 phút, **Webhook HMAC-SHA256** (PoC-2 + cổng giả lập `payment-simulator/`), xử lý ngoại lệ QR & xác nhận thủ công.
- **Kho & FEFO:** Nhập kho theo đợt/HSD, trừ tồn **FEFO** nguyên tử chống bán âm đồng thời (**PoC-1**), đề xuất & duyệt điều chỉnh tồn, thẻ kho lịch sử nhập/xuất, cảnh báo tồn thấp & sắp hết hạn.
- **Danh mục & Giá:** Quản lý SKU, nhập CSV 300 dòng (xem trước & tách dòng lỗi), đổi giá giữ nguyên giá đơn cũ, quy trình in tem giá & Kho xác nhận đã thay tem.
- **Quản trị, Bảo mật & Hiệu năng:** Phân quyền RBAC nhiều vai trò tức thì, giới hạn tốc độ đăng nhập `429` chống Brute-Force, **Cache 2 tầng Frontend/Backend** (`TanStack Query` + `localStorage` TTL, `APCu/File Cache` + `ETag 304`), tách chunk Vite, quản lý ca thu ngân & duyệt chênh lệch, Dashboard thời gian thực, 3 báo cáo xuất **CSV UTF-8 BOM** chống Formula Injection, và **Nhật ký kiểm toán (`AUDIT_LOG`)** chỉ ghi thêm.

## 1. Yêu cầu môi trường

- **XAMPP** (cài tại `C:\xampp` hoặc `D:\xampp` với Apache, PHP 8.0+ và MariaDB 10.4+).
- **Node.js 18+** *(bắt buộc khi clone mã nguồn từ GitHub vì repo không đẩy sẵn `node_modules` và `frontend/dist`)*.

## 2. Chạy hệ thống từ GitHub trong 3 bước

1. Mở **XAMPP Control Panel** và bấm **Start** cho **Apache** và **MySQL**.
2. Clone đúng nhánh **`sprint3-5-hoan-thien`** và chạy cài đặt tự động (tự `npm install`, tự build Frontend, đồng bộ sang `htdocs\taphoa`, tạo CSDL + nạp dữ liệu demo):
   ```powershell
   git clone -b sprint3-5-hoan-thien https://github.com/TriNiTy577/QuanLyCuaHang.git
   cd QuanLyCuaHang
   powershell -ExecutionPolicy Bypass -File .\deploy-xampp.ps1 -FreshDb
   ```
   *(Hoặc nháy đúp thẳng file **`CAI_DAT.bat`** ở thư mục gốc của repo.)*
3. Mở trình duyệt Chrome hoặc Edge và truy cập:
   - **Ứng dụng POS & Quản trị:** `http://localhost/taphoa`
   - **Cổng giả lập Webhook QR (PoC-2):** `http://localhost/taphoa/payment-simulator/`

> **Chế độ phát triển bằng `npm run dev` (tùy chọn):** Sau khi đã chạy bước 2 để có Backend PHP + CSDL trên XAMPP, bạn có thể chạy Frontend hot-reload ở cổng `5173` bằng lệnh `cd frontend && npm run dev`, rồi truy cập `http://localhost:5173`.

## 3. Tài khoản demo (chỉ dùng cho môi trường demo)

| Tên đăng nhập | Mật khẩu | Vai trò | Trang vào mặc định |
|:---|:---|:---|:---|
| `owner` | `Owner@123` | Chủ cửa hàng | Trang chủ (`/`) |
| `cashier` | `Cashier@123` | Thu ngân | POS (`/pos`) |
| `warehouse` | `Warehouse@123` | Nhân viên kho | Nhập kho (`/goods-receipts`) |
| `multi` | `Multi@123` | Thu ngân + Nhân viên kho | POS (`/pos`, menu gộp 2 vai trò) |

## 4. Cấu trúc dự án

```
QuanLyCuaHang/
├── backend/                # REST API PHP 8 (/api/v1) theo mô-đun
│   ├── public/             # Front controller index.php + .htaccess
│   ├── src/                # auth, user, catalog, inventory, sales, payment, shift, report, audit, common
│   ├── storage/imports/    # Bộ đệm phiên xem trước CSV (TTL 30 phút)
│   └── tests/              # 43 test (Unit + Tích hợp MariaDB + PoC-1 + PoC-2 + Sprint 3–5)
├── payment-simulator/      # Mini web giả lập cổng thanh toán gửi Webhook HMAC-SHA256
├── database/
│   ├── migrations/         # V1__erd_v1.sql (19 bảng), V2__seed_base.sql
│   ├── migrate.php         # Công cụ chạy migration tự động
│   └── seed_demo.php       # Nạp dữ liệu demo (FEFO, tồn 1, hết hạn, ngừng bán)
├── frontend/               # React 18 + Vite + TypeScript + Tailwind + Radix UI + @zxing/browser + qrcode
├── sample-data/            # skus_300.csv (5 dòng lỗi), skus_broken_header.csv, script sinh CSV
├── docs/                   # API.md, DECISIONS.md, TRACEABILITY.md, DEMO.md, PROMPT_SPRINT_3_TO_5.md
├── deploy-xampp.ps1        # Script triển khai 1 lệnh sang C:\xampp\htdocs\taphoa
├── CAI_DAT.bat             # Trình cài đặt 1-click trên Windows
└── .env.example            # Mẫu biến môi trường (không đưa bí mật thật vào Git)
```

## 5. Biến môi trường (`.env`)

Script `deploy-xampp.ps1` / `CAI_DAT.bat` tự tạo `.env` từ `.env.example` (hoặc bổ sung các biến còn thiếu nếu đã có `.env` từ Sprint 1–2):

- `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_NAME=taphoa_pos`, `DB_USER=root`, `DB_PASS=`
- `JWT_SECRET`: khóa bí mật ký JWT (HS256, cookie `HttpOnly; SameSite=Strict`, hạn 8 giờ).
- `SHIFT_VARIANCE_THRESHOLD=50000`: ngưỡng chênh lệch quỹ (đồng) yêu cầu Chủ cửa hàng xác nhận.
- `WEBHOOK_SECRET`: khóa bí mật ký/xác thực `X-Webhook-Signature` (HMAC-SHA256).
- `QR_EXPIRE_MINUTES=5`, `QR_BANK_BIN`, `QR_BANK_ACCOUNT`, `QR_ACCOUNT_NAME`: cấu hình sinh mã QR động VietQR.

## 6. Chạy kiểm thử tự động

- **Backend (47/47 test — Unit + Tích hợp MariaDB thật + PoC-1 + PoC-2 + Sprint 3–5 + Cache + Bảo mật):**
  ```powershell
  C:\xampp\php\php.exe backend\tests\run_tests.php
  ```
- **Frontend (101/101 test — Vitest):**
  ```powershell
  Set-Location frontend; npm.cmd test
  ```
- **Kịch bản kiểm thử đầy đủ:** Xem [docs/TEST_SCENARIOS.md](docs/TEST_SCENARIOS.md).

## 7. Xử lý nhanh nếu không chạy được

- **`'vite' is not recognized` hoặc lỗi build Frontend:** Kiểm tra đã cài **Node.js 18+** (`node -v`), xóa `frontend\node_modules` (nếu cài dở) rồi chạy lại `deploy-xampp.ps1 -FreshDb` hoặc `cd frontend && npm install`.
- **Lỗi kết nối CSDL / MySQL:** Đảm bảo đã bấm **Start** cho **MySQL** và **Apache** trong XAMPP Control Panel (cổng `3306`, user `root`, mật khẩu trống).
- **Vào `http://localhost/taphoa` bị trang trắng hoặc `404`:** Kiểm tra bạn đang đứng đúng nhánh `sprint3-5-hoan-thien` (`git branch`) trước khi chạy `deploy-xampp.ps1`.
- **Mở trên `http://localhost/taphoa/api/v1/health`:** Nếu trả về `{"status":"ok",...}` là Apache & PHP đã hoạt động bình thường.
