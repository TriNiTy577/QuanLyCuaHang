<?php
declare(strict_types=1);

namespace App\Sales;

use App\Audit\AuditService;
use App\Common\ApiException;
use App\Common\Cache;
use App\Common\Response;
use App\Inventory\InventoryService;
use DateTimeImmutable;
use PDO;
use PDOException;

final class SalesService
{
    private PDO $pdo;
    private InventoryService $inventory;
    private ?AuditService $audit;

    public function __construct(PDO $pdo, InventoryService $inventory, ?AuditService $audit = null)
    {
        $this->pdo       = $pdo;
        $this->inventory = $inventory;
        $this->audit     = $audit;
    }

    /**
     * Tạo đơn nháp trong ca đang mở (AC9.1).
     * @return array<string, mixed>
     */
    public function createOrder(int $cashierId): array
    {
        $shiftStmt = $this->pdo->prepare("SELECT shift_id FROM shift WHERE cashier_id = ? AND status = 'OPEN' LIMIT 1");
        $shiftStmt->execute([$cashierId]);
        $shiftId = $shiftStmt->fetchColumn();

        if (!$shiftId) {
            throw new ApiException(409, 'SHIFT_NOT_OPEN', 'Vui lòng mở ca trước khi bán hàng');
        }

        $this->pdo->beginTransaction();
        try {
            $tempRef = 'TMP' . bin2hex(random_bytes(8));
            $this->pdo->prepare("
                INSERT INTO sales_order (ref_code, shift_id, status, total_amount)
                VALUES (?, ?, 'DRAFT', 0)
            ")->execute([$tempRef, (int)$shiftId]);
            $orderId = (int)$this->pdo->lastInsertId();

            $refCode = self::generateRefCode($orderId);
            $this->pdo->prepare("UPDATE sales_order SET ref_code = ? WHERE order_id = ?")
                ->execute([$refCode, $orderId]);

            $this->pdo->commit();
            Cache::invalidateReportCaches();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }

        return $this->getOrder($orderId);
    }

    /**
     * @return array<string, mixed>
     */
    public function getOrder(int $orderId): array
    {
        $this->inventory->expireStaleQrPayments();
        $stmt = $this->pdo->prepare("SELECT * FROM sales_order WHERE order_id = ?");
        $stmt->execute([$orderId]);
        $order = $stmt->fetch();
        if (!$order) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng');
        }

        $itemStmt = $this->pdo->prepare("
            SELECT oi.order_item_id, oi.sku_id, oi.quantity, oi.unit_price,
                   s.sku_name, s.barcode, s.internal_code, s.unit
            FROM order_item oi
            JOIN sku s ON s.sku_id = oi.sku_id
            WHERE oi.order_id = ?
            ORDER BY oi.order_item_id ASC
        ");
        $itemStmt->execute([$orderId]);
        $items = [];
        foreach ($itemStmt->fetchAll() as $row) {
            $qty = (int)$row['quantity'];
            $price = (int)$row['unit_price'];
            $items[] = [
                'order_item_id' => (int)$row['order_item_id'],
                'sku_id'        => (int)$row['sku_id'],
                'sku_name'      => $row['sku_name'],
                'barcode'       => $row['barcode'],
                'internal_code' => $row['internal_code'],
                'unit'          => $row['unit'],
                'quantity'      => $qty,
                'unit_price'    => $price,
                'line_total'    => $qty * $price,
                'available_qty' => $this->inventory->getAvailableQty((int)$row['sku_id']),
            ];
        }

        $payment = null;
        $pStmt = $this->pdo->prepare("
            SELECT p.payment_id, p.method, p.amount, p.status, p.paid_at,
                   cp.cash_given, cp.change_amount,
                   qp.qr_content, qp.expires_at, qp.bank_txn_id, qp.confirm_method
            FROM payment p
            LEFT JOIN cash_payment cp ON cp.payment_id = p.payment_id
            LEFT JOIN qr_payment qp ON qp.payment_id = p.payment_id
            WHERE p.order_id = ?
            ORDER BY (p.status = 'SUCCESS') DESC, (p.status = 'PENDING') DESC, p.payment_id DESC
            LIMIT 1
        ");
        $pStmt->execute([$orderId]);
        $pRow = $pStmt->fetch();
        if ($pRow) {
            $payment = [
                'payment_id'     => (int)$pRow['payment_id'],
                'method'         => $pRow['method'],
                'amount'         => (int)$pRow['amount'],
                'status'         => $pRow['status'],
                'cash_given'     => $pRow['cash_given'] !== null ? (int)$pRow['cash_given'] : null,
                'change_amount'  => $pRow['change_amount'] !== null ? (int)$pRow['change_amount'] : null,
                'qr_content'     => $pRow['qr_content'],
                'expires_at'     => Response::isoDateTime($pRow['expires_at']),
                'bank_txn_id'    => $pRow['bank_txn_id'],
                'confirm_method' => $pRow['confirm_method'],
                'paid_at'        => Response::isoDateTime($pRow['paid_at']),
            ];
        }

        return [
            'order_id'     => (int)$order['order_id'],
            'ref_code'     => $order['ref_code'],
            'shift_id'     => (int)$order['shift_id'],
            'status'       => $order['status'],
            'total_amount' => (int)$order['total_amount'],
            'created_at'   => Response::isoDateTime($order['created_at']),
            'paid_at'      => Response::isoDateTime($order['paid_at']),
            'items'        => $items,
            'payment'      => $payment,
        ];
    }

    /**
     * Danh sách đơn hàng theo ca (hỗ trợ ShiftDetailPage & quản lý).
     * @return array{items: array<int, array<string, mixed>>, total: int}
     */
    public function listOrders(?int $shiftId, ?int $cashierId, bool $isOwner): array
    {
        $this->inventory->expireStaleQrPayments();
        $where = [];
        $params = [];
        if ($shiftId !== null && $shiftId > 0) {
            $where[] = "o.shift_id = ?";
            $params[] = $shiftId;
        }
        if (!$isOwner && $cashierId !== null) {
            $where[] = "s.cashier_id = ?";
            $params[] = $cashierId;
        }
        $whereSql = $where ? 'WHERE ' . implode(' AND ', $where) : '';

        $stmt = $this->pdo->prepare("
            SELECT o.order_id, o.ref_code, o.shift_id, o.status, o.total_amount, o.created_at, o.paid_at,
                   (SELECT p.method FROM payment p WHERE p.order_id = o.order_id AND p.status = 'SUCCESS' LIMIT 1) AS payment_method
            FROM sales_order o
            JOIN shift s ON s.shift_id = o.shift_id
            {$whereSql}
            ORDER BY o.order_id DESC
            LIMIT 200
        ");
        $stmt->execute($params);
        $items = array_map(fn($r) => [
            'order_id'       => (int)$r['order_id'],
            'ref_code'       => $r['ref_code'],
            'shift_id'       => (int)$r['shift_id'],
            'status'         => $r['status'],
            'total_amount'   => (int)$r['total_amount'],
            'payment_method' => $r['payment_method'],
            'created_at'     => Response::isoDateTime($r['created_at']),
            'paid_at'        => Response::isoDateTime($r['paid_at']),
        ], $stmt->fetchAll());

        return ['items' => $items, 'total' => count($items)];
    }

    /**
     * Thêm hàng vào giỏ (AC7.1, AC7.2, AC7.4, AC7.5, AC15.4, BR-01, BR-06).
     * Máy chủ tự lấy giá và tính tổng.
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function addItem(int $orderId, array $data): array
    {
        $qty = isset($data['quantity']) ? (int)$data['quantity'] : 1;
        if ($qty <= 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Số lượng phải lớn hơn 0');
        }

        $order = $this->requireDraftOrder($orderId);

        // Tra SKU theo sku_id hoặc code (barcode / internal_code)
        $sku = null;
        if (isset($data['sku_id']) && (int)$data['sku_id'] > 0) {
            $sStmt = $this->pdo->prepare("SELECT * FROM sku WHERE sku_id = ?");
            $sStmt->execute([(int)$data['sku_id']]);
            $sku = $sStmt->fetch();
        } elseif (isset($data['code']) && trim((string)$data['code']) !== '') {
            $code = trim((string)$data['code']);
            $sStmt = $this->pdo->prepare("SELECT * FROM sku WHERE barcode = ? OR internal_code = ? LIMIT 1");
            $sStmt->execute([$code, $code]);
            $sku = $sStmt->fetch();
        }

        if (!$sku) {
            throw new ApiException(404, 'BARCODE_NOT_FOUND', 'Không tìm thấy mã vạch');
        }

        $skuId = (int)$sku['sku_id'];

        if ($sku['status'] === 'DISCONTINUED') {
            throw new ApiException(409, 'ITEM_DISCONTINUED', 'Hàng đã ngừng bán');
        }

        $available = $this->inventory->getAvailableQty($skuId);
        if ($available <= 0) {
            if ($this->inventory->hasOnlyExpiredStock($skuId)) {
                throw new ApiException(409, 'EXPIRED_STOCK', 'Hết hàng còn hạn');
            }
            throw new ApiException(409, 'OUT_OF_STOCK', 'Không đủ hàng', [
                'sku_id'    => $skuId,
                'available' => 0,
            ]);
        }

        // Kiểm tra SKU đã có trong giỏ chưa (AC7.1 cộng dồn)
        $exStmt = $this->pdo->prepare("SELECT order_item_id, quantity FROM order_item WHERE order_id = ? AND sku_id = ?");
        $exStmt->execute([$orderId, $skuId]);
        $existingItem = $exStmt->fetch();

        $newQty = ($existingItem ? (int)$existingItem['quantity'] : 0) + $qty;
        if ($newQty > $available) {
            throw new ApiException(409, 'OUT_OF_STOCK', "Không đủ hàng, chỉ còn {$available}", [
                'sku_id'    => $skuId,
                'available' => $available,
            ]);
        }

        $this->pdo->beginTransaction();
        try {
            if ($existingItem) {
                $this->pdo->prepare("UPDATE order_item SET quantity = ? WHERE order_item_id = ?")
                    ->execute([$newQty, (int)$existingItem['order_item_id']]);
            } else {
                // Chốt đơn giá tại thời điểm thêm dòng (BR-06)
                $this->pdo->prepare("
                    INSERT INTO order_item (order_id, sku_id, quantity, unit_price)
                    VALUES (?, ?, ?, ?)
                ")->execute([$orderId, $skuId, $newQty, (int)$sku['price']]);
            }

            $this->recalculateOrderTotal($orderId);
            $this->pdo->commit();
            Cache::invalidateReportCaches();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }

        return $this->getOrder($orderId);
    }

    /**
     * Sửa số lượng dòng hàng trong giỏ (AC7.5).
     * @return array<string, mixed>
     */
    public function updateItem(int $orderId, int $itemId, int $quantity): array
    {
        if ($quantity <= 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Số lượng phải lớn hơn 0');
        }
        $this->requireDraftOrder($orderId);

        $stmt = $this->pdo->prepare("SELECT * FROM order_item WHERE order_item_id = ? AND order_id = ?");
        $stmt->execute([$itemId, $orderId]);
        $item = $stmt->fetch();
        if (!$item) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy dòng hàng trong giỏ');
        }

        $skuId = (int)$item['sku_id'];
        $available = $this->inventory->getAvailableQty($skuId);
        if ($quantity > $available) {
            throw new ApiException(409, 'OUT_OF_STOCK', "Không đủ hàng, chỉ còn {$available}", [
                'sku_id'    => $skuId,
                'available' => $available,
            ]);
        }

        $this->pdo->beginTransaction();
        try {
            $this->pdo->prepare("UPDATE order_item SET quantity = ? WHERE order_item_id = ?")
                ->execute([$quantity, $itemId]);
            $this->recalculateOrderTotal($orderId);
            $this->pdo->commit();
            Cache::invalidateReportCaches();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }

        return $this->getOrder($orderId);
    }

    /**
     * Xóa dòng hàng khỏi giỏ (AC7.3). Chỉ cho xóa khi đơn DRAFT.
     * @return array<string, mixed>
     */
    public function deleteItem(int $orderId, int $itemId): array
    {
        $this->requireDraftOrder($orderId);

        $stmt = $this->pdo->prepare("DELETE FROM order_item WHERE order_item_id = ? AND order_id = ?");
        $stmt->execute([$itemId, $orderId]);
        if ($stmt->rowCount() === 0) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy dòng hàng trong giỏ');
        }

        $this->recalculateOrderTotal($orderId);
        return $this->getOrder($orderId);
    }

    /**
     * Hủy đơn nháp (Thu ngân) hoặc hủy đơn Chờ xử lý PENDING_REVIEW để nhả tồn (Chủ cửa hàng, US-12).
     * @return array<string, mixed>
     */
    public function cancelOrder(int $orderId, ?int $actorId = null, bool $isOwner = false, string $reason = ''): array
    {
        $stmt = $this->pdo->prepare("SELECT * FROM sales_order WHERE order_id = ?");
        $stmt->execute([$orderId]);
        $order = $stmt->fetch();
        if (!$order) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng');
        }

        if ($order['status'] === 'DRAFT') {
            $this->pdo->prepare("UPDATE sales_order SET status = 'CANCELLED' WHERE order_id = ?")
                ->execute([$orderId]);
            return $this->getOrder($orderId);
        }

        if ($order['status'] === 'PENDING_REVIEW') {
            if (!$isOwner) {
                throw new ApiException(403, 'FORBIDDEN', 'Chỉ Chủ cửa hàng mới được hủy đơn Chờ xử lý');
            }
            $this->pdo->beginTransaction();
            try {
                $this->pdo->prepare("UPDATE payment SET status = 'CANCELLED' WHERE order_id = ? AND status = 'PENDING'")
                    ->execute([$orderId]);
                $this->pdo->prepare("UPDATE sales_order SET status = 'CANCELLED' WHERE order_id = ?")
                    ->execute([$orderId]);
                if ($this->audit !== null) {
                    $this->audit->log(
                        $actorId,
                        'QR_EXCEPTION_CANCEL',
                        'SALES_ORDER',
                        $orderId,
                        ['status' => 'PENDING_REVIEW', 'ref_code' => $order['ref_code']],
                        ['status' => 'CANCELLED'],
                        $reason !== '' ? $reason : 'Chủ cửa hàng hủy đơn Chờ xử lý và nhả tồn tạm giữ'
                    );
                }
                $this->pdo->commit();
            } catch (\Throwable $e) {
                if ($this->pdo->inTransaction()) {
                    $this->pdo->rollBack();
                }
                throw $e;
            }
            return $this->getOrder($orderId);
        }

        throw new ApiException(409, 'ORDER_NOT_PAYABLE', 'Không thể hủy đơn hàng ở trạng thái hiện tại');
    }

    /**
     * Thanh toán tiền mặt + Trừ tồn FEFO trong một giao dịch CSDL nguyên tử (US-08 & US-15).
     * Thử lại tối đa 2 lần nếu gặp deadlock/xung đột khóa.
     *
     * @return array<string, mixed>
     */
    public function payCash(int $actorId, int $orderId, int $cashGiven, ?callable $faultInjector = null): array
    {
        $maxRetries = 2;
        $attempt = 0;

        while (true) {
            $attempt++;
            try {
                return $this->executePayCashTransaction($actorId, $orderId, $cashGiven, $faultInjector);
            } catch (PDOException $e) {
                if ($this->pdo->inTransaction()) {
                    $this->pdo->rollBack();
                }
                $sqlState = $e->getCode();
                $driverCode = $e->errorInfo[1] ?? 0;
                $isDeadlock = ($sqlState === '40001') || in_array((int)$driverCode, [1213, 1205], true);
                if ($isDeadlock && $attempt <= $maxRetries) {
                    usleep(50000 * $attempt);
                    continue;
                }
                throw $e;
            }
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function executePayCashTransaction(int $actorId, int $orderId, int $cashGiven, ?callable $faultInjector): array
    {
        $this->pdo->beginTransaction();
        try {
            $oStmt = $this->pdo->prepare("SELECT * FROM sales_order WHERE order_id = ? FOR UPDATE");
            $oStmt->execute([$orderId]);
            $order = $oStmt->fetch();
            if (!$order) {
                throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng');
            }
            if ($order['status'] !== 'DRAFT') {
                throw new ApiException(409, 'ORDER_NOT_PAYABLE', 'Đơn hàng không ở trạng thái có thể thanh toán');
            }

            // Kiểm tra ca đang mở
            $sStmt = $this->pdo->prepare("SELECT status FROM shift WHERE shift_id = ?");
            $sStmt->execute([(int)$order['shift_id']]);
            if ($sStmt->fetchColumn() !== 'OPEN') {
                throw new ApiException(409, 'SHIFT_NOT_OPEN', 'Ca làm việc đã đóng, không thể thanh toán');
            }

            // Nạp các dòng hàng theo thứ tự cố định sku_id ASC để tránh deadlock khi khóa nhiều SKU
            $iStmt = $this->pdo->prepare("
                SELECT order_item_id, sku_id, quantity, unit_price
                FROM order_item
                WHERE order_id = ?
                ORDER BY sku_id ASC
            ");
            $iStmt->execute([$orderId]);
            $items = $iStmt->fetchAll();

            if (empty($items)) {
                throw new ApiException(400, 'VALIDATION_ERROR', 'Giỏ hàng đang trống, không thể thanh toán');
            }

            $totalAmount = 0;
            foreach ($items as $it) {
                $totalAmount += ((int)$it['quantity']) * ((int)$it['unit_price']);
            }

            // Kiểm tra tiền khách đưa (AC8.2)
            if ($cashGiven < $totalAmount) {
                throw new ApiException(409, 'CASH_INSUFFICIENT', 'Tiền khách đưa chưa đủ', [
                    'total_amount' => $totalAmount,
                    'cash_given'   => $cashGiven,
                    'shortage'     => $totalAmount - $cashGiven,
                ]);
            }

            $changeAmount = self::calculateChange($totalAmount, $cashGiven);

            // Ghi PAYMENT + CASH_PAYMENT
            $this->pdo->prepare("
                INSERT INTO payment (order_id, method, amount, status, paid_at)
                VALUES (?, 'CASH', ?, 'SUCCESS', CURRENT_TIMESTAMP(3))
            ")->execute([$orderId, $totalAmount]);
            $paymentId = (int)$this->pdo->lastInsertId();

            $this->pdo->prepare("
                INSERT INTO cash_payment (payment_id, cash_given, change_amount)
                VALUES (?, ?, ?)
            ")->execute([$paymentId, $cashGiven, $changeAmount]);

            // Điểm tiêm lỗi phục vụ test AC15.5 (rollback nguyên tử khi ngắt giữa thanh toán và trừ tồn)
            if ($faultInjector !== null) {
                $faultInjector();
            }

            // Trừ tồn FEFO cho từng dòng hàng
            foreach ($items as $it) {
                $this->inventory->deductStockFefo(
                    (int)$it['sku_id'],
                    (int)$it['quantity'],
                    (int)$it['order_item_id'],
                    $actorId
                );
            }

            // Chuyển trạng thái đơn sang PAID
            $this->pdo->prepare("
                UPDATE sales_order
                SET status = 'PAID', total_amount = ?, paid_at = CURRENT_TIMESTAMP(3)
                WHERE order_id = ?
            ")->execute([$totalAmount, $orderId]);

            $this->pdo->commit();
            Cache::invalidateReportCaches();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        $result = $this->getOrder($orderId);
        $result['change_amount'] = $changeAmount;
        return $result;
    }

    public static function generateRefCode(int $orderId, ?DateTimeImmutable $now = null): string
    {
        $dt = $now ?? new DateTimeImmutable('now');
        return 'HD' . $dt->format('ymd') . str_pad((string)$orderId, 5, '0', STR_PAD_LEFT);
    }

    public static function calculateChange(int $totalAmount, int $cashGiven): int
    {
        return $cashGiven - $totalAmount;
    }

    /**
     * @return array<string, mixed>
     */
    private function requireDraftOrder(int $orderId): array
    {
        $this->inventory->expireStaleQrPayments();
        $stmt = $this->pdo->prepare("SELECT * FROM sales_order WHERE order_id = ?");
        $stmt->execute([$orderId]);
        $order = $stmt->fetch();
        if (!$order) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng');
        }
        if ($order['status'] !== 'DRAFT') {
            throw new ApiException(409, 'ORDER_NOT_PAYABLE', 'Đơn hàng không ở trạng thái nháp');
        }
        return $order;
    }

    private function recalculateOrderTotal(int $orderId): void
    {
        $this->pdo->prepare("
            UPDATE sales_order
            SET total_amount = COALESCE((
                SELECT SUM(quantity * unit_price) FROM order_item WHERE order_id = ?
            ), 0)
            WHERE order_id = ?
        ")->execute([$orderId, $orderId]);
    }
}
