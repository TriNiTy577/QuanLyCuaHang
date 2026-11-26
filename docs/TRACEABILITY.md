# TRACEABILITY.md — Ma trận Truy vết Acceptance Criteria → Kiểm thử

Kết quả dưới đây được lấy từ lần chạy thực tế trên **XAMPP (PHP 8.0.30 + MariaDB 10.4.32)** và **Vitest 2.1.9**.

- **Backend (`C:\xampp\php\php.exe backend\tests\run_tests.php`):** **35 / 35 ĐẠT**
- **Frontend (`npm.cmd test`):** **7 / 7 ĐẠT**

| Story | Mã AC | Mô tả ngắn | Tên Test | Trạng thái |
|:---|:---|:---|:---|:---|
| US-01 | AC1.1 | Đăng nhập đúng quyền, ẩn chức năng ngoài quyền | `AC1_1_and_AC1_2_cashierBlockedOnOwnerApi_andAuditLogged`, `core.test.ts` | Đạt |
| US-01 | AC1.2 | Chặn API ngoài quyền (403) & ghi `AUDIT_LOG ACCESS_DENIED` | `AC1_1_and_AC1_2_cashierBlockedOnOwnerApi_andAuditLogged` | Đạt |
| US-01 | AC1.3 | Sai mật khẩu trả 401 `BAD_CREDENTIALS` | `AC1_3_wrongPassword_returns401BadCredentials` | Đạt |
| US-01 | AC1.4 | Người nhiều vai trò có hợp quyền của các vai trò | `AC6_3_and_AC1_4_roleChangeTakesImmediateEffectAndUnionWorks`, `core.test.ts` | Đạt |
| US-06 | AC6.1 | Tạo tài khoản với vai trò | `AC6_1_createUserWithCashierRole` | Đạt |
| US-06 | AC6.2 | Trùng tên đăng nhập (không phân biệt hoa thường) trả 409 | `AC6_2_duplicateUsernameCaseInsensitive_returns409` | Đạt |
| US-06 | AC6.3 | Đổi vai trò có hiệu lực ngay ở thao tác kế tiếp & ghi nhật ký | `AC6_3_and_AC1_4_roleChangeTakesImmediateEffectAndUnionWorks` | Đạt |
| US-06 | AC6.4 | Khóa tài khoản có hiệu lực ngay, giữ lịch sử | `AC6_4_lockAccountBlocksImmediately_andKeepsHistory` | Đạt |
| US-06 | AC6.5 | Đặt lại mật khẩu làm mật khẩu cũ hết hiệu lực | `AC6_5_resetPasswordInvalidatesOldPassword` | Đạt |
| US-06 | AC6.6 | Từ chối khóa hoặc gỡ vai trò Chủ cửa hàng cuối cùng (`LAST_OWNER`) | `AC6_6_cannotLockOrDemoteLastOwner` | Đạt |
| US-02 | AC2.1 | Tạo SKU và quét/tra được theo mã | `AC2_1_createSkuAndFindByCode` | Đạt |
| US-02 | AC2.2 | Từ chối mã vạch trùng (`DUPLICATE_BARCODE`) | `AC2_2_duplicateBarcodeRejected` | Đạt |
| US-02 | AC2.3 | SKU không mã vạch tự gán mã nội bộ `NB...` | `AC2_3_noBarcodeAssignsInternalCode` | Đạt |
| US-02 | AC2.4 | Ngừng bán SKU giữ nguyên lịch sử và tồn | `AC2_4_discontinueSku` | Đạt |
| US-03 | AC3.1 | Nhập CSV 300 dòng (5 lỗi): xem trước, xác nhận chỉ lưu 295 dòng hợp lệ | `AC3_1_and_AC3_3_csvImport300Rows_5Errors_saves295Valid` | Đạt |
| US-03 | AC3.2 | File thiếu cột bắt buộc bị từ chối cả file (`CSV_MISSING_COLUMN`) | `AC3_2_csvBrokenHeaderRejected` | Đạt |
| US-03 | AC3.3 | Dòng trùng mã vạch đã có trong DB bị đánh lỗi, không ghi đè | `AC3_1_and_AC3_3_csvImport300Rows_5Errors_saves295Valid` | Đạt |
| US-14 | AC14.1 | Xác nhận phiếu nhập tăng tồn ngay và lưu đợt hàng có HSD | `AC14_1_goodsReceiptConfirmIncreasesStockAndCreatesBatch` | Đạt |
| US-14 | AC14.2 | Thiếu HSD cho hàng có hạn trả `400 MISSING_EXPIRY` | `AC14_2_missingExpiryOnExpirySku_returns400` | Đạt |
| US-14 | AC14.3 | HSD ≤ ngày nhập trả `409 EXPIRED_STOCK` | `AC14_3_expiredDateRejectedWith409` | Đạt |
| US-14 | AC14.4 | Trùng số phiếu giao trả `409 DUPLICATE_DELIVERY_NOTE` | `AC14_4_duplicateDeliveryNoteNoRejected` | Đạt |
| US-14 | AC14.5 | Mã chưa có trong danh mục trả `404 BARCODE_NOT_FOUND` | `AC14_5_unknownSkuRejected` | Đạt |
| US-14 | AC14.6 | Hàng không có hạn không yêu cầu HSD và gộp vào 1 đợt duy nhất | `AC14_6_noExpirySkuDoesNotRequireExpiryAndMergesSingleBatch` | Đạt |
| US-09 | AC9.1 | Chưa mở ca không tạo được đơn (`SHIFT_NOT_OPEN`) | `AC9_1_createOrderWithoutOpenShiftRejected` | Đạt |
| US-09 | AC9.2 | Mở ca với quỹ đầu ca cho phép bán hàng | `AC9_2_openShiftAndAllowOrderCreation` | Đạt |
| US-09 | AC9.3 | Tiền mặt kỳ vọng = quỹ đầu ca + tiền mặt thu (không tính QR) | `AC9_3_and_AC9_4_closeShiftWithinThresholdLocksAutomatically`, `UNIT_cashChangeAndExpectedCash` | Đạt |
| US-09 | AC9.4 | Chênh lệch trong ngưỡng (20.000đ ≤ 50.000đ) tự khóa ca | `AC9_3_and_AC9_4_closeShiftWithinThresholdLocksAutomatically` | Đạt |
| US-09 | AC9.5 | Chênh lệch vượt ngưỡng (120.000đ > 50.000đ) chờ Chủ xác nhận & ghi nhật ký | `AC9_5_closeShiftOverThresholdRequiresOwnerApprovalAndLogsAudit` | Đạt |
| US-07 | AC7.1 | Quét mã hợp lệ thêm dòng, quét lại cộng dồn | `AC7_1_to_AC7_5_posCartScanIncrementDeleteDiscontinuedAndOutOfStock` | Đạt |
| US-07 | AC7.2 | Mã không tồn tại báo 404, giỏ không đổi | `AC7_1_to_AC7_5_posCartScanIncrementDeleteDiscontinuedAndOutOfStock` | Đạt |
| US-07 | AC7.3 | Xóa dòng hàng tính lại tổng ngay | `AC7_1_to_AC7_5_posCartScanIncrementDeleteDiscontinuedAndOutOfStock` | Đạt |
| US-07 | AC7.4 | Hàng ngừng bán bị chặn (`ITEM_DISCONTINUED`) | `AC7_1_to_AC7_5_posCartScanIncrementDeleteDiscontinuedAndOutOfStock` | Đạt |
| US-07 | AC7.5 | Vượt tồn khả dụng bị chặn (`OUT_OF_STOCK`) | `AC7_1_to_AC7_5_posCartScanIncrementDeleteDiscontinuedAndOutOfStock` | Đạt |
| US-08 | AC8.1 | Khách đưa đủ (200k/150k): thối 50k, hoàn tất đơn, trừ tồn | `AC8_1_AC8_2_AC8_3_cashPaymentAndUniqueRefCodes` | Đạt |
| US-08 | AC8.2 | Khách đưa thiếu (100k/150k) trả `409 CASH_INSUFFICIENT` | `AC8_1_AC8_2_AC8_3_cashPaymentAndUniqueRefCodes` | Đạt |
| US-08 | AC8.3 | Hai đơn liên tiếp có `ref_code` duy nhất khác nhau | `AC8_1_AC8_2_AC8_3_cashPaymentAndUniqueRefCodes` | Đạt |
| US-15 | AC15.1 | Độ trễ cập nhật tồn trên 100 giao dịch: **100/100 ≤ 3s** (avg 4,71ms, p95 6,6ms) | `AC15_1_latency100Transactions_95PercentUnder3Seconds` | Đạt |
| US-15 | AC15.2 | **PoC-1**: 10 tiến trình đồng thời trên SKU tồn 1 → 1 thành công, 9 `OUT_OF_STOCK`, tồn = 0 | `AC15_2_PoC1_concurrent10ProcessesOnLastUnit_onlyOneSucceeds` | Đạt |
| US-15 | AC15.3 | Trừ tồn theo FEFO (đợt HSD gần nhất trước, tràn sang đợt sau tạo nhiều `STOCK_MOVEMENT`) | `AC15_3_fefoDeductsEarliestExpiryFirstAndSpansMultipleBatches` | Đạt |
| US-15 | AC15.4 | Mọi đợt đã hết hạn bị chặn bán (`EXPIRED_STOCK`) | `AC15_4_expiredStockOnlyCannotBeSold` | Đạt |
| US-15 | AC15.5 | Tiêm lỗi giữa ghi thanh toán và trừ tồn → quay lui toàn bộ giao dịch | `AC15_5_faultBetweenPaymentAndStockDeductionRollsBackAtomically` | Đạt |
| BR-10 | BR-10 | `AUDIT_LOG` chỉ ghi thêm (trigger CSDL chặn `UPDATE` và `DELETE`) | `BR10_auditLogAppendOnlyTriggerForbidsUpdateAndDelete` | Đạt |
