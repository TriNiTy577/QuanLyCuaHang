# API.md — Hợp đồng REST API Sprint 1–2 (`/api/v1`)

- **Đường dẫn gốc:** `http://localhost/taphoa/api/v1`
- **Định dạng:** JSON UTF-8; thời gian ISO 8601 múi giờ `+07:00`; tiền là số nguyên đồng.
- **Xác thực:** Cookie `taphoa_token` (`HttpOnly; SameSite=Strict`, JWT HS256 chỉ chứa `uid`, TTL 8 giờ; máy chủ nạp lại user và vai trò từ CSDL ở mỗi request).
- **Định dạng lỗi chuẩn:** `{"code": "...", "message": "...", "details": {...}}`

| Nhóm | Phương thức | Đường dẫn | Vai trò | Mã lỗi chính |
|:---|:---|:---|:---|:---|
| Hệ thống | `GET` | `/health` | Công khai | — |
| Auth | `POST` | `/auth/login` | Công khai | `401 BAD_CREDENTIALS`, `403 ACCOUNT_LOCKED` |
| Auth | `POST` | `/auth/logout` | Đã đăng nhập | `401 UNAUTHENTICATED` |
| Auth | `GET` | `/auth/me` | Đã đăng nhập | `401 UNAUTHENTICATED`, `403 ACCOUNT_LOCKED` |
| Tài khoản | `GET` | `/users` | `OWNER` | `403 FORBIDDEN` |
| Tài khoản | `POST` | `/users` | `OWNER` | `409 DUPLICATE_USERNAME` |
| Tài khoản | `PATCH` | `/users/{id}` | `OWNER` | `409 LAST_OWNER` |
| Tài khoản | `PUT` | `/users/{id}/roles` | `OWNER` | `409 LAST_OWNER` |
| Tài khoản | `POST` | `/users/{id}/reset-password` | `OWNER` | `404 NOT_FOUND` |
| Danh mục | `GET` | `/categories` | Tất cả | — |
| Danh mục | `POST` | `/categories` | `OWNER` | `400 VALIDATION_ERROR` |
| Danh mục | `PATCH` | `/categories/{id}` | `OWNER` | `400 VALIDATION_ERROR` |
| SKU | `GET` | `/skus` (`q, category_id, status, page, size`) | Tất cả | — |
| SKU | `GET` | `/skus/by-code/{code}` | `OWNER, CASHIER, WAREHOUSE` | `404 BARCODE_NOT_FOUND` |
| SKU | `POST` | `/skus` | `OWNER` | `409 DUPLICATE_BARCODE` |
| SKU | `PATCH` | `/skus/{id}` | `OWNER` | `409 DUPLICATE_BARCODE` |
| Nhập CSV | `POST` | `/skus/import/preview` (multipart `file`) | `OWNER` | `400 CSV_MISSING_COLUMN` |
| Nhập CSV | `POST` | `/skus/import/confirm` (`{import_id}`) | `OWNER` | `404 NOT_FOUND` |
| Nhập kho | `GET` | `/goods-receipts` | `WAREHOUSE, OWNER` | — |
| Nhập kho | `POST` | `/goods-receipts` | `WAREHOUSE, OWNER` | `409 DUPLICATE_DELIVERY_NOTE`, `400 MISSING_EXPIRY` |
| Nhập kho | `PATCH` | `/goods-receipts/{id}` | `WAREHOUSE, OWNER` | `409 RECEIPT_ALREADY_CONFIRMED` |
| Nhập kho | `POST` | `/goods-receipts/{id}/confirm` | `WAREHOUSE, OWNER` | `409 EXPIRED_STOCK`, `409 DUPLICATE_DELIVERY_NOTE` |
| Tồn kho | `GET` | `/inventory` (`q, page, size`) | `OWNER, CASHIER, WAREHOUSE` | — |
| Ca | `POST` | `/shifts/open` (`{opening_cash}`) | `CASHIER` | `409 SHIFT_ALREADY_OPEN` |
| Ca | `GET` | `/shifts/current` | `CASHIER` | `404 SHIFT_NOT_OPEN` |
| Ca | `GET` | `/shifts` (`?status=PENDING_APPROVAL`) | `OWNER, CASHIER` | — |
| Ca | `POST` | `/shifts/{id}/close` (`{counted_cash}`) | `CASHIER` | `409 SHIFT_NOT_OPEN` |
| Ca | `POST` | `/shifts/{id}/approve` (`{note}`) | `OWNER` | `409 SHIFT_NOT_PENDING_APPROVAL` |
| Bán hàng | `POST` | `/orders` | `CASHIER` | `409 SHIFT_NOT_OPEN` |
| Bán hàng | `GET` | `/orders/{id}` | `CASHIER, OWNER` | `404 NOT_FOUND` |
| Bán hàng | `POST` | `/orders/{id}/items` (`{sku_id \| code, quantity}`) | `CASHIER` | `404 BARCODE_NOT_FOUND`, `409 ITEM_DISCONTINUED`, `409 EXPIRED_STOCK`, `409 OUT_OF_STOCK` |
| Bán hàng | `PATCH` | `/orders/{id}/items/{itemId}` (`{quantity}`) | `CASHIER` | `409 OUT_OF_STOCK` |
| Bán hàng | `DELETE` | `/orders/{id}/items/{itemId}` | `CASHIER` | `409 ORDER_NOT_PAYABLE` |
| Bán hàng | `POST` | `/orders/{id}/cancel` | `CASHIER` | `409 ORDER_NOT_PAYABLE` |
| Thanh toán | `POST` | `/orders/{id}/payments/cash` (`{cash_given}`) | `CASHIER` | `409 CASH_INSUFFICIENT`, `409 OUT_OF_STOCK` |
