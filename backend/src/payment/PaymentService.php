<?php
declare(strict_types=1);

namespace App\Payment;

use App\Audit\AuditService;
use App\Common\ApiException;
use App\Common\Cache;
use App\Common\Env;
use App\Common\Response;
use App\Inventory\InventoryService;
use App\Sales\SalesService;
use DateTimeImmutable;
use PDO;
use PDOException;

/**
 * Dịch vụ thanh toán QR động, đối soát Webhook (idempotency + HMAC) và xử lý ngoại lệ (US-10, 11, 12, 13).
 */
final class PaymentService
{
    private PDO $pdo;
    private InventoryService $inventory;
    private SalesService $sales;
    private AuditService $audit;
    private PaymentGatewayAdapter $gateway;

    public function __construct(
        PDO $pdo,
        InventoryService $inventory,
        SalesService $sales,
        AuditService $audit,
        ?PaymentGatewayAdapter $gateway = null
    ) {
        $this->pdo       = $pdo;
        $this->inventory = $inventory;
        $this->sales     = $sales;
        $this->audit     = $audit;
        $this->gateway   = $gateway ?? new SimulatedGatewayAdapter();
    }

    /**
     * Tạo mã QR động cho đơn hàng và tạm giữ tồn 5 phút (US-10, BR-01, BR-03).
     * @return array<string, mixed>
     */
    public function createQrPayment(int $actorId, int $orderId): array
    {
        $this->inventory->expireStaleQrPayments();
        $expireMinutes = Env::getInt('QR_EXPIRE_MINUTES', 5);

        $this->pdo->beginTransaction();
        try {
            $oStmt = $this->pdo->prepare("SELECT * FROM sales_order WHERE order_id = ? FOR UPDATE");
            $oStmt->execute([$orderId]);
            $order = $oStmt->fetch();
            if (!$order) {
                throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng');
            }
            if ($order['status'] !== 'DRAFT') {
                throw new ApiException(409, 'ORDER_NOT_PAYABLE', 'Đơn hàng không ở trạng thái nháp để tạo mã QR');
            }

            // Kiểm tra ca đang mở
            $sStmt = $this->pdo->prepare("SELECT status FROM shift WHERE shift_id = ?");
            $sStmt->execute([(int)$order['shift_id']]);
            if ($sStmt->fetchColumn() !== 'OPEN') {
                throw new ApiException(409, 'SHIFT_NOT_OPEN', 'Ca làm việc đã đóng, không thể tạo thanh toán');
            }

            $iStmt = $this->pdo->prepare("
                SELECT order_item_id, sku_id, quantity, unit_price
                FROM order_item
                WHERE order_id = ?
                ORDER BY sku_id ASC
            ");
            $iStmt->execute([$orderId]);
            $items = $iStmt->fetchAll();
            if (empty($items)) {
                throw new ApiException(400, 'VALIDATION_ERROR', 'Giỏ hàng đang trống');
            }

            // Kiểm tra tồn khả dụng cho từng SKU (khóa đợt hàng theo thứ tự cố định tránh race condition PoC-1)
            $totalAmount = 0;
            foreach ($items as $it) {
                $skuId = (int)$it['sku_id'];
                $qty   = (int)$it['quantity'];
                $totalAmount += $qty * (int)$it['unit_price'];

                $lockStmt = $this->pdo->prepare("
                    SELECT COALESCE(SUM(qty_on_hand), 0)
                    FROM batch
                    WHERE sku_id = ? AND (expiry_date IS NULL OR expiry_date > CURRENT_DATE())
                    FOR UPDATE
                ");
                $lockStmt->execute([$skuId]);
                $validStock = (int)$lockStmt->fetchColumn();
                $reserved   = $this->inventory->getQrReservedQty($skuId, $orderId, false);
                $avail      = max(0, $validStock - $reserved);

                if ($avail < $qty) {
                    throw new ApiException(409, 'OUT_OF_STOCK', "Không đủ hàng, chỉ còn {$avail}", [
                        'sku_id'    => $skuId,
                        'available' => $avail,
                    ]);
                }
            }

            // Hủy các thanh toán QR PENDING cũ nếu có trên đơn này
            $this->pdo->prepare("UPDATE payment SET status = 'CANCELLED' WHERE order_id = ? AND method = 'QR' AND status = 'PENDING'")
                ->execute([$orderId]);

            $qrContent = $this->gateway->buildQrContent($order['ref_code'], $totalAmount);
            $expiresAt = (new DateTimeImmutable('now'))->modify("+{$expireMinutes} minutes")->format('Y-m-d H:i:s.v');

            $this->pdo->prepare("
                INSERT INTO payment (order_id, method, amount, status)
                VALUES (?, 'QR', ?, 'PENDING')
            ")->execute([$orderId, $totalAmount]);
            $paymentId = (int)$this->pdo->lastInsertId();

            $this->pdo->prepare("
                INSERT INTO qr_payment (payment_id, qr_content, expires_at)
                VALUES (?, ?, ?)
            ")->execute([$paymentId, $qrContent, $expiresAt]);

            $this->pdo->prepare("
                UPDATE sales_order
                SET status = 'AWAITING_QR', total_amount = ?
                WHERE order_id = ?
            ")->execute([$totalAmount, $orderId]);

            $this->pdo->commit();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return [
            'payment_id'   => $paymentId,
            'order_id'     => $orderId,
            'ref_code'     => $order['ref_code'],
            'amount'       => $totalAmount,
            'qr_content'   => $qrContent,
            'expires_at'   => Response::isoDateTime($expiresAt),
            'status'       => 'PENDING',
            'order_status' => 'AWAITING_QR',
        ];
    }

    /**
     * Hủy thanh toán QR đang chờ để khách đổi sang tiền mặt (US-10, BR-03).
     * @return array<string, mixed>
     */
    public function cancelQrPayment(int $actorId, int $paymentId): array
    {
        $this->pdo->beginTransaction();
        try {
            $pStmt = $this->pdo->prepare("SELECT * FROM payment WHERE payment_id = ? FOR UPDATE");
            $pStmt->execute([$paymentId]);
            $payment = $pStmt->fetch();
            if (!$payment) {
                throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy giao dịch thanh toán');
            }
            if ($payment['method'] !== 'QR' || $payment['status'] !== 'PENDING') {
                throw new ApiException(409, 'ORDER_NOT_PAYABLE', 'Chỉ có thể hủy giao dịch QR đang chờ thanh toán');
            }

            $orderId = (int)$payment['order_id'];
            $oStmt = $this->pdo->prepare("SELECT status FROM sales_order WHERE order_id = ? FOR UPDATE");
            $oStmt->execute([$orderId]);
            $orderStatus = $oStmt->fetchColumn();
            if ($orderStatus !== 'AWAITING_QR') {
                throw new ApiException(409, 'ORDER_NOT_PAYABLE', 'Đơn hàng không còn ở trạng thái chờ QR');
            }

            $this->pdo->prepare("UPDATE payment SET status = 'CANCELLED' WHERE payment_id = ?")
                ->execute([$paymentId]);
            $this->pdo->prepare("UPDATE sales_order SET status = 'DRAFT' WHERE order_id = ?")
                ->execute([$orderId]);

            $this->pdo->commit();
            Cache::invalidateReportCaches();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return $this->sales->getOrder($orderId);
    }

    /**
     * Tiếp nhận và đối soát webhook thanh toán từ cổng thanh toán (US-11, US-12, BR-04, BR-05, PoC-2).
     * @return array<string, mixed>
     */
    public function handleWebhook(string $rawBody, string $signature, ?callable $faultInjector = null): array
    {
        // 1. Xác thực chữ ký HMAC trước mọi xử lý (BR-04)
        if (!$this->gateway->verifySignature($rawBody, $signature)) {
            $this->audit->log(
                null,
                'WEBHOOK_INVALID_SIGNATURE',
                'WEBHOOK_EVENT',
                null,
                null,
                ['signature_prefix' => substr($signature, 0, 12)],
                'Webhook sai chữ ký HMAC bị từ chối'
            );
            throw new ApiException(401, 'INVALID_SIGNATURE', 'Chữ ký webhook không hợp lệ');
        }

        $parsed = $this->gateway->parseWebhookPayload($rawBody);
        $bankTxnId = $parsed['bank_txn_id'];
        $orderRef  = $parsed['order_ref'];
        $amount    = $parsed['amount'];

        // Giải phóng các đơn QR đã quá hạn 5 phút trước khi đối soát
        $this->inventory->expireStaleQrPayments();

        $this->pdo->beginTransaction();
        try {
            // 2. Chống xử lý trùng (Idempotency) qua khóa duy nhất bank_txn_id
            $dupStmt = $this->pdo->prepare("SELECT event_id, match_status FROM webhook_event WHERE bank_txn_id = ? FOR UPDATE");
            $dupStmt->execute([$bankTxnId]);
            $existingEvent = $dupStmt->fetch();
            if ($existingEvent) {
                $this->pdo->commit();
                return [
                    'status'       => 'DUPLICATE_IGNORED',
                    'event_id'     => (int)$existingEvent['event_id'],
                    'match_status' => $existingEvent['match_status'],
                    'bank_txn_id'  => $bankTxnId,
                ];
            }

            // 3. Tra đơn hàng theo ref_code
            $order = null;
            if ($orderRef !== '') {
                $oStmt = $this->pdo->prepare("SELECT * FROM sales_order WHERE ref_code = ? FOR UPDATE");
                $oStmt->execute([$orderRef]);
                $order = $oStmt->fetch() ?: null;
            }

            if (!$order) {
                $eventId = $this->insertWebhookEvent($bankTxnId, null, $orderRef, $amount, 'UNMATCHED');
                $this->pdo->commit();
                return [
                    'status'       => 'UNMATCHED',
                    'event_id'     => $eventId,
                    'match_status' => 'UNMATCHED',
                ];
            }

            $orderId = (int)$order['order_id'];

            // Tìm bản ghi QR_PAYMENT gần nhất của đơn
            $qpStmt = $this->pdo->prepare("
                SELECT p.payment_id, p.amount AS expected_amount, p.status AS payment_status,
                       qp.expires_at
                FROM payment p
                JOIN qr_payment qp ON qp.payment_id = p.payment_id
                WHERE p.order_id = ? AND p.method = 'QR'
                ORDER BY p.payment_id DESC
                LIMIT 1
                FOR UPDATE
            ");
            $qpStmt->execute([$orderId]);
            $qrPay = $qpStmt->fetch() ?: null;
            $qrPaymentId = $qrPay ? (int)$qrPay['payment_id'] : null;

            $nowStr = (new DateTimeImmutable('now'))->format('Y-m-d H:i:s.v');

            // 4. Kiểm tra đơn đến muộn / hết hạn / đã đóng hoặc hủy (BR-05)
            $isLate = !$qrPay
                || $order['status'] !== 'AWAITING_QR'
                || $qrPay['payment_status'] !== 'PENDING'
                || ($qrPay['expires_at'] <= $nowStr);

            if ($isLate) {
                $eventId = $this->insertWebhookEvent($bankTxnId, $qrPaymentId, $orderRef, $amount, 'LATE');
                $this->pdo->commit();
                return [
                    'status'       => 'LATE',
                    'event_id'     => $eventId,
                    'order_id'     => $orderId,
                    'match_status' => 'LATE',
                ];
            }

            // 5. Sai số tiền → đơn chuyển PENDING_REVIEW, giữ tồn, không trừ tồn (BR-04, US-12)
            $expectedAmount = (int)$order['total_amount'];
            if ($amount !== $expectedAmount) {
                $eventId = $this->insertWebhookEvent($bankTxnId, $qrPaymentId, $orderRef, $amount, 'AMOUNT_MISMATCH');
                $this->pdo->prepare("UPDATE sales_order SET status = 'PENDING_REVIEW' WHERE order_id = ?")
                    ->execute([$orderId]);

                $this->audit->log(
                    null,
                    'QR_AMOUNT_MISMATCH',
                    'SALES_ORDER',
                    $orderId,
                    ['status' => 'AWAITING_QR', 'expected_amount' => $expectedAmount],
                    ['status' => 'PENDING_REVIEW', 'received_amount' => $amount, 'bank_txn_id' => $bankTxnId],
                    'Webhook QR sai số tiền, giữ đơn Chờ xử lý'
                );

                $this->pdo->commit();
                return [
                    'status'          => 'AMOUNT_MISMATCH',
                    'event_id'        => $eventId,
                    'order_id'        => $orderId,
                    'expected_amount' => $expectedAmount,
                    'received_amount' => $amount,
                    'match_status'    => 'AMOUNT_MISMATCH',
                ];
            }

            // 6. Khớp đúng mã đơn và đúng số tiền → Trừ tồn FEFO & đóng đơn nguyên tử (US-11)
            $eventId = $this->insertWebhookEvent($bankTxnId, $qrPaymentId, $orderRef, $amount, 'MATCHED');

            $this->pdo->prepare("
                UPDATE payment
                SET status = 'SUCCESS', paid_at = CURRENT_TIMESTAMP(3)
                WHERE payment_id = ?
            ")->execute([$qrPaymentId]);

            $this->pdo->prepare("
                UPDATE qr_payment
                SET bank_txn_id = ?, confirm_method = 'WEBHOOK'
                WHERE payment_id = ?
            ")->execute([$bankTxnId, $qrPaymentId]);

            if ($faultInjector !== null) {
                $faultInjector();
            }

            $iStmt = $this->pdo->prepare("
                SELECT order_item_id, sku_id, quantity
                FROM order_item
                WHERE order_id = ?
                ORDER BY sku_id ASC
            ");
            $iStmt->execute([$orderId]);
            foreach ($iStmt->fetchAll() as $it) {
                $this->inventory->deductStockFefo(
                    (int)$it['sku_id'],
                    (int)$it['quantity'],
                    (int)$it['order_item_id'],
                    null,
                    $orderId
                );
            }

            $this->pdo->prepare("
                UPDATE sales_order
                SET status = 'PAID', paid_at = CURRENT_TIMESTAMP(3)
                WHERE order_id = ?
            ")->execute([$orderId]);

            $this->pdo->commit();
            Cache::invalidateReportCaches();
            return [
                'status'       => 'MATCHED',
                'event_id'     => $eventId,
                'order_id'     => $orderId,
                'ref_code'     => $orderRef,
                'bank_txn_id'  => $bankTxnId,
                'match_status' => 'MATCHED',
            ];
        } catch (PDOException $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            // Bắt trường hợp race condition 2 webhook giống hệt nhau chạm UNIQUE bank_txn_id cùng mili-giây
            if ((int)($e->errorInfo[1] ?? 0) === 1062 && str_contains($e->getMessage(), 'uk_webhook_bank_txn_id')) {
                return [
                    'status'      => 'DUPLICATE_IGNORED',
                    'bank_txn_id' => $bankTxnId,
                ];
            }
            throw $e;
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }
    }

    /**
     * Xác nhận thanh toán QR thủ công bởi Chủ cửa hàng (US-13, FR-13).
     * Áp dụng cho đơn AWAITING_QR hoặc PENDING_REVIEW.
     * @return array<string, mixed>
     */
    public function manualConfirm(int $ownerId, int $paymentId, string $bankTxnId, string $note = ''): array
    {
        $bankTxnId = trim($bankTxnId);
        if ($bankTxnId === '') {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập mã giao dịch ngân hàng (sao kê)');
        }

        $this->pdo->beginTransaction();
        try {
            $pStmt = $this->pdo->prepare("
                SELECT p.*, qp.bank_txn_id AS existing_txn
                FROM payment p
                JOIN qr_payment qp ON qp.payment_id = p.payment_id
                WHERE p.payment_id = ? AND p.method = 'QR'
                FOR UPDATE
            ");
            $pStmt->execute([$paymentId]);
            $payment = $pStmt->fetch();
            if (!$payment) {
                throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy giao dịch QR');
            }
            if ($payment['status'] === 'SUCCESS') {
                throw new ApiException(409, 'ORDER_NOT_PAYABLE', 'Giao dịch này đã được thanh toán trước đó');
            }

            $orderId = (int)$payment['order_id'];
            $oStmt = $this->pdo->prepare("SELECT * FROM sales_order WHERE order_id = ? FOR UPDATE");
            $oStmt->execute([$orderId]);
            $order = $oStmt->fetch();
            if (!$order || !in_array($order['status'], ['AWAITING_QR', 'PENDING_REVIEW'], true)) {
                throw new ApiException(409, 'ORDER_NOT_PAYABLE', 'Chỉ có thể xác nhận thủ công cho đơn đang chờ QR hoặc Chờ xử lý');
            }

            // Kiểm tra mã giao dịch ngân hàng chưa gắn cho đơn khác
            $dup = $this->pdo->prepare("SELECT payment_id FROM qr_payment WHERE bank_txn_id = ? AND payment_id <> ?");
            $dup->execute([$bankTxnId, $paymentId]);
            if ($dup->fetchColumn()) {
                throw new ApiException(409, 'DUPLICATE_BANK_TXN', 'Mã giao dịch ngân hàng này đã được sử dụng cho đơn khác');
            }

            $oldStatus = $order['status'];

            $this->pdo->prepare("
                UPDATE payment
                SET status = 'SUCCESS', paid_at = CURRENT_TIMESTAMP(3)
                WHERE payment_id = ?
            ")->execute([$paymentId]);

            $this->pdo->prepare("
                UPDATE qr_payment
                SET bank_txn_id = ?, confirm_method = 'MANUAL', confirmed_by = ?
                WHERE payment_id = ?
            ")->execute([$bankTxnId, $ownerId, $paymentId]);

            // Trừ tồn FEFO
            $iStmt = $this->pdo->prepare("
                SELECT order_item_id, sku_id, quantity
                FROM order_item
                WHERE order_id = ?
                ORDER BY sku_id ASC
            ");
            $iStmt->execute([$orderId]);
            foreach ($iStmt->fetchAll() as $it) {
                $this->inventory->deductStockFefo(
                    (int)$it['sku_id'],
                    (int)$it['quantity'],
                    (int)$it['order_item_id'],
                    $ownerId,
                    $orderId
                );
            }

            $this->pdo->prepare("
                UPDATE sales_order
                SET status = 'PAID', paid_at = CURRENT_TIMESTAMP(3)
                WHERE order_id = ?
            ")->execute([$orderId]);

            $this->audit->log(
                $ownerId,
                'QR_MANUAL_CONFIRM',
                'SALES_ORDER',
                $orderId,
                ['status' => $oldStatus],
                ['status' => 'PAID', 'payment_id' => $paymentId, 'bank_txn_id' => $bankTxnId],
                $note !== '' ? $note : 'Chủ cửa hàng xác nhận thanh toán QR thủ công theo sao kê'
            );

            $this->pdo->commit();
            Cache::invalidateReportCaches();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return $this->sales->getOrder($orderId);
    }

    /**
     * Danh sách ngoại lệ QR cho Chủ cửa hàng (US-12):
     *  - pending_review_orders: đơn PENDING_REVIEW (hoặc AWAITING_QR cần hỗ trợ)
     *  - unmatched_events: webhook LATE / UNMATCHED / AMOUNT_MISMATCH chưa hoặc đã xử lý
     * @return array<string, mixed>
     */
    public function listQrExceptions(): array
    {
        $this->inventory->expireStaleQrPayments();

        $ordersStmt = $this->pdo->query("
            SELECT o.order_id, o.ref_code, o.shift_id, o.status, o.total_amount, o.created_at,
                   p.payment_id, qp.expires_at,
                   u.full_name AS cashier_name,
                   (SELECT we.amount FROM webhook_event we WHERE we.qr_payment_id = p.payment_id ORDER BY we.event_id DESC LIMIT 1) AS received_amount,
                   (SELECT we.bank_txn_id FROM webhook_event we WHERE we.qr_payment_id = p.payment_id ORDER BY we.event_id DESC LIMIT 1) AS webhook_bank_txn_id
            FROM sales_order o
            JOIN shift s ON s.shift_id = o.shift_id
            JOIN user_account u ON u.user_id = s.cashier_id
            LEFT JOIN payment p ON p.order_id = o.order_id AND p.method = 'QR'
                AND p.payment_id = (SELECT MAX(p2.payment_id) FROM payment p2 WHERE p2.order_id = o.order_id AND p2.method = 'QR')
            LEFT JOIN qr_payment qp ON qp.payment_id = p.payment_id
            WHERE o.status IN ('PENDING_REVIEW', 'AWAITING_QR')
            ORDER BY (o.status = 'PENDING_REVIEW') DESC, o.order_id DESC
        ");
        $pendingOrders = array_map(fn($r) => [
            'order_id'            => (int)$r['order_id'],
            'ref_code'            => $r['ref_code'],
            'shift_id'            => (int)$r['shift_id'],
            'status'              => $r['status'],
            'total_amount'        => (int)$r['total_amount'],
            'received_amount'     => $r['received_amount'] !== null ? (int)$r['received_amount'] : null,
            'webhook_bank_txn_id' => $r['webhook_bank_txn_id'],
            'payment_id'          => $r['payment_id'] !== null ? (int)$r['payment_id'] : null,
            'cashier_name'        => $r['cashier_name'],
            'created_at'          => Response::isoDateTime($r['created_at']),
            'expires_at'          => Response::isoDateTime($r['expires_at']),
        ], $ordersStmt->fetchAll());

        $eventsStmt = $this->pdo->query("
            SELECT we.*, u.full_name AS resolved_by_name
            FROM webhook_event we
            LEFT JOIN user_account u ON u.user_id = we.resolved_by
            WHERE we.match_status IN ('LATE', 'UNMATCHED', 'AMOUNT_MISMATCH')
            ORDER BY (we.resolved_at IS NULL) DESC, we.event_id DESC
            LIMIT 100
        ");
        $unmatchedEvents = array_map(fn($r) => [
            'event_id'           => (int)$r['event_id'],
            'bank_txn_id'        => $r['bank_txn_id'],
            'qr_payment_id'      => $r['qr_payment_id'] !== null ? (int)$r['qr_payment_id'] : null,
            'order_ref_received' => $r['order_ref_received'],
            'amount'             => (int)$r['amount'],
            'received_at'        => Response::isoDateTime($r['received_at']),
            'match_status'       => $r['match_status'],
            'resolved_by'        => $r['resolved_by'] !== null ? (int)$r['resolved_by'] : null,
            'resolved_by_name'   => $r['resolved_by_name'],
            'resolved_at'        => Response::isoDateTime($r['resolved_at']),
            'resolution_note'    => $r['resolution_note'],
        ], $eventsStmt->fetchAll());

        $unresolvedCount = 0;
        foreach ($pendingOrders as $po) {
            if ($po['status'] === 'PENDING_REVIEW') $unresolvedCount++;
        }
        foreach ($unmatchedEvents as $ev) {
            if ($ev['resolved_at'] === null && in_array($ev['match_status'], ['LATE', 'UNMATCHED'], true)) {
                $unresolvedCount++;
            }
        }

        return [
            'pending_review_orders' => $pendingOrders,
            'unmatched_events'      => $unmatchedEvents,
            'unresolved_count'      => $unresolvedCount,
        ];
    }

    /**
     * Đánh dấu đã xử lý tiền về chưa khớp đơn (US-12, BR-05).
     * @return array<string, mixed>
     */
    public function resolveWebhookEvent(int $ownerId, int $eventId, string $note): array
    {
        $note = trim($note);
        if ($note === '') {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập ghi chú xử lý');
        }

        $stmt = $this->pdo->prepare("SELECT * FROM webhook_event WHERE event_id = ?");
        $stmt->execute([$eventId]);
        $ev = $stmt->fetch();
        if (!$ev) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy bản ghi tiền về');
        }
        if ($ev['resolved_at'] !== null) {
            throw new ApiException(409, 'ALREADY_RESOLVED', 'Sự kiện này đã được xử lý trước đó');
        }

        $this->pdo->beginTransaction();
        try {
            $this->pdo->prepare("
                UPDATE webhook_event
                SET resolved_by = ?, resolved_at = CURRENT_TIMESTAMP(3), resolution_note = ?
                WHERE event_id = ?
            ")->execute([$ownerId, $note, $eventId]);

            $this->audit->log(
                $ownerId,
                'WEBHOOK_RESOLVE',
                'WEBHOOK_EVENT',
                $eventId,
                ['match_status' => $ev['match_status'], 'resolved_at' => null],
                ['resolution_note' => $note, 'bank_txn_id' => $ev['bank_txn_id'], 'amount' => (int)$ev['amount']],
                $note
            );

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }

        return [
            'event_id'        => $eventId,
            'resolved_by'     => $ownerId,
            'resolution_note' => $note,
            'resolved'        => true,
        ];
    }

    private function insertWebhookEvent(
        string $bankTxnId,
        ?int $qrPaymentId,
        string $orderRef,
        int $amount,
        string $matchStatus
    ): int {
        $this->pdo->prepare("
            INSERT INTO webhook_event (bank_txn_id, qr_payment_id, order_ref_received, amount, match_status)
            VALUES (?, ?, ?, ?, ?)
        ")->execute([$bankTxnId, $qrPaymentId, $orderRef !== '' ? $orderRef : null, $amount, $matchStatus]);
        return (int)$this->pdo->lastInsertId();
    }
}
