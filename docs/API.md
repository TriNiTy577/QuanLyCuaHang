# API.md — Hợp đồng REST API đầy đủ Sprint 1–5 (`/api/v1`)

- **Đường dẫn gốc:** `http://localhost/taphoa/api/v1`
- **Định dạng:** JSON UTF-8; thời gian ISO 8601 múi giờ `+07:00`; tiền là số nguyên đồng.
- **Xác thực:** Cookie `taphoa_token` (`HttpOnly; SameSite=Strict`, JWT HS256 chỉ chứa `uid`, TTL 8 giờ; máy chủ nạp lại user và vai trò từ CSDL ở mỗi request).
- **Webhook:** Xác thực bằng header `X-Webhook-Signature` (HMAC-SHA256 của raw JSON body dùng `WEBHOOK_SECRET`, so sánh hằng thời gian `hash_equals`).
- **Định dạng lỗi chuẩn:** `{"code": "...", "message": "...", "details": {...}}`

| Nhóm | Phương thức | Đường dẫn | Vai trò | Mã lỗi chính |
|:---|:---|:---|:---|:---|
| Hệ thống | `GET` | `/health` | Công khai | — |
| Auth | `POST` | `/auth/login` | Công khai | `401 BAD_CREDENTIALS`, `403 ACCOUNT_LOCKED` |
| Auth | `POST` | `/auth/logout` | Đã đăng nhập | `401 UNAUTHENTICATED` |
| Auth | `GET` | `/auth/me` | Đã đăng nhập | `401 UNAUTHENTICATED`, `403 ACCOUNT_LOCKED` |
| Tài khoản (US-06) | `GET` | `/users` | `OWNER` | `403 FORBIDDEN` |
| Tài khoản | `POST` | `/users` | `OWNER` | `409 DUPLICATE_USERNAME` |
| Tài khoản | `PATCH` | `/users/{id}` | `OWNER` | `409 LAST_OWNER` |
| Tài khoản | `PUT` | `/users/{id}/roles` | `OWNER` | `409 LAST_OWNER` |
| Tài khoản | `POST` | `/users/{id}/reset-password` | `OWNER` | `404 NOT_FOUND` |
| Danh mục | `GET` | `/categories` | Tất cả | — |
| Danh mục | `POST` | `/categories` | `OWNER` | `400 VALIDATION_ERROR` |
| Danh mục | `PATCH` | `/categories/{id}` | `OWNER` | `400 VALIDATION_ERROR` |
| SKU (US-02) | `GET` | `/skus` (`q, category_id, status, page, size`) | Tất cả | — |
| SKU | `GET` | `/skus/by-code/{code}` | `OWNER, CASHIER, WAREHOUSE` | `404 BARCODE_NOT_FOUND` |
| SKU | `POST` | `/skus` | `OWNER` | `409 DUPLICATE_BARCODE` |
| SKU | `PATCH` | `/skus/{id}` (không sửa giá) | `OWNER` | `409 DUPLICATE_BARCODE` |
| Đổi giá (US-04) | `POST` | `/skus/{id}/price-changes` (`{new_price, reason}`) | `OWNER` | `400 VALIDATION_ERROR`, `409 PRICE_UNCHANGED` |
| Thẻ kho (US-17) | `GET` | `/skus/{id}/stock-movements` (`?batch_id=`) | `WAREHOUSE, OWNER` | `404 NOT_FOUND` |
| Nhập CSV (US-03) | `POST` | `/skus/import/preview` (multipart `file`) | `OWNER` | `400 CSV_MISSING_COLUMN` |
| Nhập CSV | `POST` | `/skus/import/confirm` (`{import_id}`) | `OWNER` | `404 NOT_FOUND` |
| Tem giá (US-04, 05) | `GET` | `/label-reprints` (`?status=PENDING\|EXPORTED\|CONFIRMED`) | `OWNER, WAREHOUSE` | — |
| Tem giá | `POST` | `/label-reprints/export` (`{ids?}`) | `OWNER` | — |
| Tem giá | `POST` | `/label-reprints/{id}/confirm` | `WAREHOUSE` | `409 INVALID_STATE` |
| Nhập kho (US-14) | `GET` | `/goods-receipts` | `WAREHOUSE, OWNER` | — |
| Nhập kho | `GET` | `/goods-receipts/{id}` | `WAREHOUSE, OWNER` | `404 NOT_FOUND` |
| Nhập kho | `POST` | `/goods-receipts` | `WAREHOUSE, OWNER` | `409 DUPLICATE_DELIVERY_NOTE`, `400 MISSING_EXPIRY` |
| Nhập kho | `PATCH` | `/goods-receipts/{id}` | `WAREHOUSE, OWNER` | `409 RECEIPT_ALREADY_CONFIRMED` |
| Nhập kho | `POST` | `/goods-receipts/{id}/confirm` | `WAREHOUSE, OWNER` | `409 EXPIRED_STOCK`, `409 DUPLICATE_DELIVERY_NOTE` |
| Tồn kho | `GET` | `/inventory` (`q, page, size`) | `OWNER, CASHIER, WAREHOUSE` | — |
| Điều chỉnh tồn (US-16) | `GET` | `/stock-adjustments` (`?status=PENDING\|APPROVED\|REJECTED`) | `WAREHOUSE, OWNER` | — |
| Điều chỉnh tồn | `POST` | `/stock-adjustments` (`{batch_id, qty_diff, reason_type, reason_note}`) | `WAREHOUSE` | `400 VALIDATION_ERROR`, `409 INSUFFICIENT_BATCH_STOCK` |
| Điều chỉnh tồn | `POST` | `/stock-adjustments/{id}/approve` (`{decision_note?}`) | `OWNER` | `409 ALREADY_DECIDED`, `409 INSUFFICIENT_BATCH_STOCK` |
| Điều chỉnh tồn | `POST` | `/stock-adjustments/{id}/reject` (`{decision_note}`) | `OWNER` | `400 VALIDATION_ERROR`, `409 ALREADY_DECIDED` |
| Ca (US-09) | `POST` | `/shifts/open` (`{opening_cash}`) | `CASHIER, OWNER` | `409 SHIFT_ALREADY_OPEN` |
| Ca | `GET` | `/shifts/current` | `CASHIER, OWNER` | `404 SHIFT_NOT_OPEN` |
| Ca | `GET` | `/shifts` (`?status=PENDING_APPROVAL`) | `OWNER, CASHIER` | — |
| Ca | `GET` | `/shifts/{id}` | `OWNER, CASHIER` | `403 FORBIDDEN` |
| Ca | `POST` | `/shifts/{id}/close` (`{counted_cash}`) | `CASHIER, OWNER` | `409 SHIFT_NOT_OPEN` |
| Ca | `POST` | `/shifts/{id}/approve` (`{note}`) | `OWNER` | `409 SHIFT_NOT_PENDING_APPROVAL` |
| Bán hàng (US-07, 08) | `GET` | `/orders` (`?shift_id=`) | `CASHIER, OWNER` | — |
| Bán hàng | `POST` | `/orders` | `CASHIER, OWNER` | `409 SHIFT_NOT_OPEN` |
| Bán hàng | `GET` | `/orders/{id}` | `CASHIER, OWNER` | `404 NOT_FOUND` |
| Bán hàng | `POST` | `/orders/{id}/items` (`{sku_id \| code, quantity}`) | `CASHIER, OWNER` | `404 BARCODE_NOT_FOUND`, `409 ITEM_DISCONTINUED`, `409 EXPIRED_STOCK`, `409 OUT_OF_STOCK` |
| Bán hàng | `PATCH` | `/orders/{id}/items/{itemId}` (`{quantity}`) | `CASHIER, OWNER` | `409 OUT_OF_STOCK` |
| Bán hàng | `DELETE` | `/orders/{id}/items/{itemId}` | `CASHIER, OWNER` | `409 ORDER_NOT_PAYABLE` |
| Bán hàng | `POST` | `/orders/{id}/cancel` (`{reason?}`) | `CASHIER, OWNER` | `409 ORDER_NOT_PAYABLE` |
| Giảm giá | `PATCH` | `/orders/{id}/discount` | `CASHIER, OWNER` | 400 INVALID_DISCOUNT, 409 ORDER_CHANGED, 403 FORBIDDEN |
| Tiền mặt (US-08) | `POST` | `/orders/{id}/payments/cash` (`{cash_given, expected_total?}`) | `CASHIER, OWNER` | `409 CASH_INSUFFICIENT`, `409 OUT_OF_STOCK` |
| QR động (US-10) | `POST` | `/orders/{id}/payments/qr` (`{expected_total?}`) | `CASHIER, OWNER` | `409 ORDER_NOT_PAYABLE`, `409 OUT_OF_STOCK` |
| QR động | `POST` | `/payments/{id}/cancel` | `CASHIER, OWNER` | `409 INVALID_STATE` |
| Xác nhận tay (US-13) | `POST` | `/payments/{id}/manual-confirm` (`{bank_txn_id, note?}`) | `OWNER` | `400 VALIDATION_ERROR`, `409 DUPLICATE_BANK_TXN`, `409 OUT_OF_STOCK` |
| Webhook (US-11, 12) | `POST` | `/webhooks/payment` (header `X-Webhook-Signature`) | Cổng thanh toán | `401 INVALID_SIGNATURE`, `400 VALIDATION_ERROR` |
| Ngoại lệ QR (US-12) | `GET` | `/qr-exceptions` | `OWNER` | `403 FORBIDDEN` |
| Ngoại lệ QR | `POST` | `/webhook-events/{id}/resolve` (`{note}`) | `OWNER` | `400 VALIDATION_ERROR`, `409 ALREADY_RESOLVED` |
| Cảnh báo (US-18) | `GET` | `/alerts` | `WAREHOUSE, OWNER` | — |
| Dashboard (US-19) | `GET` | `/dashboard/summary` | `OWNER` | `403 FORBIDDEN` |
| Báo cáo (US-19, 22) | `GET` | `/reports/revenue` (`?from=&to=&group=day\|shift&format=csv`) | `OWNER` | — |
| Báo cáo (US-19, 22) | `GET` | `/reports/qr-reconciliation` (`?from=&to=&format=csv`) | `OWNER` | — |
| Báo cáo (US-20, 22) | `GET` | `/reports/inventory` (`?from=&to=&format=csv`) | `OWNER` | — |
| Nhật ký (US-21) | `GET` | `/audit-logs` (`?user_id=&action=&from=&to=&page=&size=`) | `OWNER` | `403 FORBIDDEN` |

## Bổ sung v4

OWNER và CASHIER bán trong ca đang mở của chính mình. Chủ xem được các ca và đơn khác để quản lý. Quyền phê duyệt ca và xử lý ngoại lệ QR giữ riêng cho OWNER. WAREHOUSE đứng riêng không thể mở ca và bán hàng.

PATCH /orders/{id}/discount nhận JSON gồm discount_amount và expected_total kiểu số nguyên đồng. Ví dụ với đơn 185.000 đồng, gửi {"discount_amount":10000,"expected_total":185000} để giảm xuống 175.000 đồng. Để bỏ giảm gửi {"discount_amount":0,"expected_total":175000}. Mức giảm áp dụng cho toàn đơn DRAFT, nhỏ hơn tổng giá các dòng. Sửa giỏ đưa mức giảm về 0. Hệ thống ghi ORDER_DISCOUNT khi lưu và khi tự bỏ giảm.

GET /orders/{id} trả thêm cashier_name, subtotal, discount_amount và items[].batches. Mỗi lô có batch_id, quantity và expiry_date dạng YYYY-MM-DD hoặc null. DRAFT hiển thị dự kiến dựa vào lô còn hạn và lượng khả dụng. PAID đọc đúng phiếu xuất từ stock_movement. Các trạng thái khác trả mảng lô rỗng.

total_amount là số phải thu. Hai luồng tiền mặt và QR tính lại từ giá đã chốt từng dòng và mức giảm đã lưu. POS gửi expected_total để phát hiện tổng thay đổi giữa các cửa sổ. Máy chủ trả 409 ORDER_CHANGED nếu số này lệch, khi đó cần mở lại đơn. Trường này tùy chọn cho yêu cầu thanh toán từ bản cũ.
