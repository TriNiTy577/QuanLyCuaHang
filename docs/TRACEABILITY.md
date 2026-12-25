# TRACEABILITY.md — Ma trận Truy vết Acceptance Criteria → Kiểm thử (Sprint 1–5)

Kết quả dưới đây được lấy từ lần chạy thực tế trên **XAMPP (Apache + PHP 8.0.30 + MariaDB 10.4.32)** và **Vitest 5.1.2**.

- **Backend (`C:\xampp\php\php.exe backend\tests\run_tests.php`):** **47 / 47 ĐẠT** (35 test Sprint 1–2 + 8 bộ test Sprint 3–5 & PoC-2 + 4 bộ test Cache & Bảo mật trên MariaDB thật)
- **Frontend (`Set-Location frontend; npm.cmd test`):** **101 / 101 ĐẠT** (4 tệp: `permissions.test.ts` 71, `format.test.ts` 23, `transformers.test.ts` 4, `clientCache.test.ts` 3)
- **Độ phủ User Stories:** **22 / 22 User Stories** (Sprint 1 đến Sprint 5 + PoC-1 + PoC-2)

## 1. Sprint 1 & Sprint 2 (US-01, 02, 03, 06, 07, 08, 09, 14, 15)

| Story | Mã AC | Mô tả ngắn | Tên Test | Trạng thái |
|:---|:---|:---|:---|:---|
| US-01 | AC1.1 | Đăng nhập đúng quyền, ẩn chức năng ngoài quyền | `AC1_1_and_AC1_2_cashierBlockedOnOwnerApi_andAuditLogged`, `permissions.test.ts` | Đạt |
| US-01 | AC1.2 | Chặn API ngoài quyền (403) & ghi `AUDIT_LOG ACCESS_DENIED` | `AC1_1_and_AC1_2_cashierBlockedOnOwnerApi_andAuditLogged` | Đạt |
| US-01 | AC1.3 | Sai mật khẩu trả 401 `BAD_CREDENTIALS` | `AC1_3_wrongPassword_returns401BadCredentials` | Đạt |
| US-01 | AC1.4 | Người nhiều vai trò có hợp quyền của các vai trò | `AC6_3_and_AC1_4_roleChangeTakesImmediateEffectAndUnionWorks`, `permissions.test.ts` | Đạt |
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
| US-07 | AC7.1–7.5 | Quét mã, cộng dồn, mã lạ 404, xóa dòng, chặn ngừng bán & vượt tồn | `AC7_1_to_AC7_5_posCartScanIncrementDeleteDiscontinuedAndOutOfStock` | Đạt |
| US-08 | AC8.1–8.3 | Thanh toán tiền mặt, tính tiền thối, chặn thiếu tiền, `ref_code` duy nhất | `AC8_1_AC8_2_AC8_3_cashPaymentAndUniqueRefCodes` | Đạt |
| US-15 | AC15.1 | Độ trễ cập nhật tồn trên 100 giao dịch: **100/100 ≤ 3s** (avg **10,70ms**, p95 **15,42ms**, max **17,19ms**) | `AC15_1_latency100Transactions_95PercentUnder3Seconds` | Đạt |
| US-15 | AC15.2 | **PoC-1**: 10 tiến trình đồng thời trên SKU tồn 1 → 1 thành công, 9 `OUT_OF_STOCK`, tồn = 0 | `AC15_2_PoC1_concurrent10ProcessesOnLastUnit_onlyOneSucceeds` | Đạt |
| US-15 | AC15.3 | Trừ tồn theo FEFO (đợt HSD gần nhất trước, tràn sang đợt sau tạo nhiều `STOCK_MOVEMENT`) | `AC15_3_fefoDeductsEarliestExpiryFirstAndSpansMultipleBatches` | Đạt |
| US-15 | AC15.4 | Mọi đợt đã hết hạn bị chặn bán (`EXPIRED_STOCK`) | `AC15_4_expiredStockOnlyCannotBeSold` | Đạt |
| US-15 | AC15.5 | Tiêm lỗi giữa ghi thanh toán và trừ tồn → quay lui toàn bộ giao dịch | `AC15_5_faultBetweenPaymentAndStockDeductionRollsBackAtomically` | Đạt |
| BR-10 | BR-10 | `AUDIT_LOG` chỉ ghi thêm (trigger CSDL chặn `UPDATE` và `DELETE`) | `BR10_auditLogAppendOnlyTriggerForbidsUpdateAndDelete` | Đạt |

## 2. Sprint 3 — Thanh toán QR động & Webhook (PoC-2: US-10, US-11, US-12)

| Story | Mã AC | Mô tả ngắn | Tên Test | Trạng thái |
|:---|:---|:---|:---|:---|
| US-10 | AC10.1–10.4 | Tạo QR động giữ tồn 5 phút trên đơn vị cuối (chặn đơn tiền mặt khác); hủy QR giải phóng giữ tồn ngay | `US10_createQrReservesLastUnit_blocksCash_cancelReleasesStock` | Đạt |
| US-11 | AC11.1–11.4 | **PoC-2**: Sai chữ ký HMAC → `401 INVALID_SIGNATURE`; chữ ký hợp lệ → `PAID` + trừ tồn FEFO; gửi trùng `bank_txn_id` → idempotent không trừ tồn lần 2 | `US11_PoC2_invalidSignature401_validWebhookFefo_andDuplicateIdempotent` | Đạt |
| US-12 | AC12.1–12.2 | **PoC-2**: Webhook sai số tiền → `PENDING_REVIEW` (không trừ tồn, vẫn giữ tồn); Chủ hủy đơn → giải phóng tồn và ghi `AUDIT_LOG` | `US12_PoC2_amountMismatchPendingReview_andOwnerCancelReleasesStock` | Đạt |
| US-12 | AC12.3–12.4 | **PoC-2**: Webhook đến sau khi QR hết hạn → ghi nhận `WEBHOOK_EVENT` trạng thái `LATE` (không tự hoàn tất); Chủ đánh dấu đã xử lý kèm ghi chú | `US12_PoC2_lateWebhookAfterExpiry_recordedAsLate_andOwnerResolves` | Đạt |

## 3. Sprint 4 & Sprint 5 (US-13, US-04, US-05, US-16, US-17, US-18, US-19, US-20, US-21, US-22)

| Story | Mã AC | Mô tả ngắn | Tên Test | Trạng thái |
|:---|:---|:---|:---|:---|
| US-13 | AC13.1–13.3 | Chủ xác nhận thanh toán QR thủ công với `bank_txn_id` (chống trùng), trừ tồn FEFO, ghi `MANUAL` và `AUDIT_LOG` | `US13_manualConfirmQrDeductsStockAndLogsAudit` | Đạt |
| US-04, US-05 | AC4.1–4.3, AC5.1–5.2, G5 | Đổi giá 20 SKU: đơn cũ giữ nguyên giá mua, tạo 20 `PRICE_CHANGE` (`PENDING`), Chủ xuất in tem (`EXPORTED`), Kho xác nhận thay tem (`CONFIRMED`), đếm chưa xác nhận = 0 | `US04_US05_and_G5_changePrice20Skus_oldOrderKeepsPrice_labelReprintAndConfirm` | Đạt |
| US-16, US-17, US-20 | AC16.1–16.4, AC17.1–17.2, AC20.1–20.2 | Kho đề xuất phiếu điều chỉnh tồn (kiểm kê/hết hạn/hư hỏng); Chủ duyệt → cập nhật tồn & ghi `STOCK_MOVEMENT` (`ADJUST`); Chủ từ chối → giữ nguyên tồn; tra thẻ kho & báo cáo hao hụt | `US16_US17_US20_stockAdjustmentApproveReject_movementsAndLossReport` | Đạt |
| US-18, US-19, US-21, US-22 | AC18–AC22 | Cảnh báo tồn thấp & sắp hết hạn; Dashboard tổng quan; Báo cáo doanh thu (ngày/ca) & đối soát QR; Nhật ký `AUDIT_LOG` lọc theo hành động; Xuất CSV có UTF-8 BOM (`0xEF 0xBB 0xBF`) | `US18_US19_US21_US22_alerts_revenueReport_auditLogs_andCsvBom` | Đạt |

## 4. Cache Frontend/Backend, Hiệu năng & Bảo mật

| Nhóm kiểm thử | Nội dung kiểm chứng | Tên Test / Công cụ | Trạng thái |
|:---|:---|:---|:---|
| Backend Cache | Cache `HIT`/`MISS` trên `CategoryService` & `AlertAndReportService` và xóa cache khi ghi dữ liệu; hỗ trợ `ETag` `304` & `X-Cache` | `PERF_cacheHitAndInvalidation_categoriesAndReports` | Đạt |
| Frontend Cache | Lưu cache đọc an toàn (`localStorage` TTL) + tách chunk Vite (`427 kB` app chính) + dọn sạch khi đăng xuất | `clientCache.test.ts` (3 test), `vite build` | Đạt |
| Brute-force | Thử sai mật khẩu > 5 lần trả `429 TOO_MANY_REQUESTS` & ghi `AUDIT_LOG LOGIN_RATE_LIMITED` | `SEC_loginBruteForceRateLimit_blocksAfter5Failures` | Đạt |
| SQLi, JWT, IDOR | Chặn payload SQLi ở login/SKU, từ chối JWT giả mạo chữ ký, cô lập đơn theo thu ngân | `SEC_sqlInjectionResistance_andJwtTampering` | Đạt |
| CSV Injection | Vô hiệu hóa công thức `=`, `+`, `@`, `-` (giữ nguyên số âm) khi xuất CSV UTF-8 BOM | `SEC_csvFormulaInjectionSanitized` | Đạt |
