<?php
declare(strict_types=1);

namespace App\Inventory;

use App\Common\ApiException;
use App\Common\Response;
use DateTimeImmutable;
use PDO;

final class InventoryService
{
    private PDO $pdo;

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
    }

    /**
     * Tự động giải phóng các đơn QR đã hết hạn 5 phút (BR-03).
     * An toàn khi gọi ngoài hoặc trong giao dịch (chỉ chạy UPDATE khi không ở trong giao dịch).
     */
    public function expireStaleQrPayments(): int
    {
        if ($this->pdo->inTransaction()) {
            return 0;
        }
        $stmt = $this->pdo->query("
            SELECT p.payment_id, p.order_id
            FROM payment p
            JOIN qr_payment qp ON qp.payment_id = p.payment_id
            JOIN sales_order o ON o.order_id = p.order_id
            WHERE p.method = 'QR'
              AND p.status = 'PENDING'
              AND o.status = 'AWAITING_QR'
              AND qp.expires_at <= CURRENT_TIMESTAMP(3)
        ");
        $expired = $stmt->fetchAll();
        if (empty($expired)) {
            return 0;
        }

        $this->pdo->beginTransaction();
        try {
            $updPay = $this->pdo->prepare("UPDATE payment SET status = 'EXPIRED' WHERE payment_id = ? AND status = 'PENDING'");
            $updOrd = $this->pdo->prepare("UPDATE sales_order SET status = 'CANCELLED' WHERE order_id = ? AND status = 'AWAITING_QR'");
            foreach ($expired as $row) {
                $updPay->execute([(int)$row['payment_id']]);
                $updOrd->execute([(int)$row['order_id']]);
            }
            $this->pdo->commit();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            return 0;
        }
        return count($expired);
    }

    /**
     * Tồn đang tạm giữ cho đơn QR chờ (AWAITING_QR chưa hết hạn hoặc PENDING_REVIEW, BR-01, BR-03).
     */
    private const RESERVED_QR = "AND (
                  o.status = 'PENDING_REVIEW'
                  OR (
                      o.status = 'AWAITING_QR'
                      AND EXISTS (
                          SELECT 1 FROM payment p
                          JOIN qr_payment qp ON qp.payment_id = p.payment_id
                          WHERE p.order_id = o.order_id
                            AND p.method = 'QR'
                            AND p.status = 'PENDING'
                            AND qp.expires_at > CURRENT_TIMESTAMP(3)
                      )
                  )
              )";

    public function getQrReservedQty(int $skuId, ?int $excludeOrderId = null, bool $autoExpire = true): int
    {
        if ($autoExpire) {
            $this->expireStaleQrPayments();
        }
        $sql = "
            SELECT COALESCE(SUM(oi.quantity), 0)
            FROM order_item oi
            JOIN sales_order o ON o.order_id = oi.order_id
            WHERE oi.sku_id = ? " . self::RESERVED_QR;
        $params = [$skuId];
        if ($excludeOrderId !== null) {
            $sql .= " AND o.order_id <> ?";
            $params[] = $excludeOrderId;
        }
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        return (int)$stmt->fetchColumn();
    }

    /**
     * Tồn khả dụng = tổng qty_on_hand các đợt còn hạn − tồn tạm giữ QR (BR-01).
     */
    public function getAvailableQty(int $skuId, ?int $excludeOrderId = null): int
    {
        $this->expireStaleQrPayments();
        $stmt = $this->pdo->prepare("
            SELECT COALESCE(SUM(qty_on_hand), 0)
            FROM batch
            WHERE sku_id = ?
              AND (expiry_date IS NULL OR expiry_date > CURRENT_DATE())
        ");
        $stmt->execute([$skuId]);
        $validStock = (int)$stmt->fetchColumn();
        return max(0, $validStock - $this->getQrReservedQty($skuId, $excludeOrderId, false));
    }

    /** A reservation limits quantity per SKU, never assigns a particular lot. */
    public function cartStock(array $ids): array
    {
        if (!$ids) return [];
        $marks = implode(',', array_fill(0, count($ids), '?'));
        $lots = $this->pdo->prepare("
            SELECT sku_id, batch_id, expiry_date, qty_on_hand FROM batch
            WHERE sku_id IN ($marks) AND qty_on_hand > 0
              AND (expiry_date IS NULL OR expiry_date > CURRENT_DATE())
        ");
        $lots->execute($ids);
        $stock = [];
        foreach ($lots->fetchAll() as $row) {
            $stock[(int)$row['sku_id']]['lots'][] = $row;
        }
        $held = $this->pdo->prepare("
            SELECT oi.sku_id, SUM(oi.quantity) AS reserved_qty
            FROM order_item oi JOIN sales_order o ON o.order_id = oi.order_id
            WHERE oi.sku_id IN ($marks) " . self::RESERVED_QR . " GROUP BY oi.sku_id");
        $held->execute($ids);
        $reserved = $held->fetchAll(PDO::FETCH_KEY_PAIR);
        foreach ($ids as $id) {
            $batches = $stock[$id]['lots'] ?? [];
            $stock[$id]['available'] = max(0, array_sum(array_column($batches, 'qty_on_hand')) - (int)($reserved[$id] ?? 0));
        }
        return $stock;
    }

    public static function previewFefo(array $lots, int $quantity): array
    {
        $result = [];
        foreach (self::sortBatchesFefo($lots) as $lot) {
            if ($quantity <= 0) break;
            $take = min($quantity, (int)$lot['qty_on_hand']);
            if ($take <= 0) continue;
            $result[] = ['batch_id' => (int)$lot['batch_id'], 'quantity' => $take, 'expiry_date' => $lot['expiry_date']];
            $quantity -= $take;
        }
        return $result;
    }

    /**
     * Kiểm tra SKU có hàng tồn nhưng tất cả đều đã hết hạn hay không (AC15.4).
     */
    public function hasOnlyExpiredStock(int $skuId): bool
    {
        $stmt = $this->pdo->prepare("
            SELECT
                COALESCE(SUM(CASE WHEN expiry_date IS NULL OR expiry_date > CURRENT_DATE() THEN qty_on_hand ELSE 0 END), 0) AS valid_qty,
                COALESCE(SUM(CASE WHEN expiry_date IS NOT NULL AND expiry_date <= CURRENT_DATE() THEN qty_on_hand ELSE 0 END), 0) AS expired_qty
            FROM batch
            WHERE sku_id = ?
        ");
        $stmt->execute([$skuId]);
        $row = $stmt->fetch();
        return ((int)$row['valid_qty'] === 0) && ((int)$row['expired_qty'] > 0);
    }

    /**
     * Trừ tồn theo FEFO trong giao dịch CSDL đang mở (US-15: AC15.2, AC15.3).
     * Khóa các đợt theo thứ tự batch_id ASC để tránh deadlock, rồi sắp xếp FEFO để trừ.
     *
     * @return array<int, array{batch_id: int, expiry_date: ?string, deducted: int}>
     */
    public function deductStockFefo(int $skuId, int $qtyNeeded, int $orderItemId, ?int $actorId, ?int $excludeOrderId = null): array
    {
        // Khóa các đợt hàng của SKU theo thứ tự cố định batch_id ASC (tránh deadlock)
        $stmt = $this->pdo->prepare("
            SELECT batch_id, expiry_date, qty_on_hand, version
            FROM batch
            WHERE sku_id = ?
              AND qty_on_hand > 0
              AND (expiry_date IS NULL OR expiry_date > CURRENT_DATE())
            ORDER BY batch_id ASC
            FOR UPDATE
        ");
        $stmt->execute([$skuId]);
        $batches = $stmt->fetchAll();

        $totalAvailable = 0;
        foreach ($batches as $b) {
            $totalAvailable += (int)$b['qty_on_hand'];
        }
        $totalAvailable = max(0, $totalAvailable - $this->getQrReservedQty($skuId, $excludeOrderId, false));

        if ($totalAvailable < $qtyNeeded) {
            throw new ApiException(409, 'OUT_OF_STOCK', 'Không đủ hàng', [
                'sku_id'    => $skuId,
                'available' => $totalAvailable,
            ]);
        }

        // Sắp xếp FEFO: đợt có HSD gần nhất trước, đợt không có HSD xếp sau cùng
        $ordered = self::sortBatchesFefo($batches);

        $remaining = $qtyNeeded;
        $deductions = [];

        $updStmt = $this->pdo->prepare("
            UPDATE batch
            SET qty_on_hand = qty_on_hand - ?, version = version + 1
            WHERE batch_id = ? AND qty_on_hand >= ?
        ");
        $movStmt = $this->pdo->prepare("
            INSERT INTO stock_movement (batch_id, movement_type, qty_change, order_item_id, created_by)
            VALUES (?, 'SALE', ?, ?, ?)
        ");

        foreach ($ordered as $batch) {
            if ($remaining <= 0) {
                break;
            }
            $batchId = (int)$batch['batch_id'];
            $avail   = (int)$batch['qty_on_hand'];
            if ($avail <= 0) {
                continue;
            }
            $take = min($remaining, $avail);

            $updStmt->execute([$take, $batchId, $take]);
            if ($updStmt->rowCount() !== 1) {
                throw new ApiException(409, 'OUT_OF_STOCK', 'Không đủ hàng', [
                    'sku_id'    => $skuId,
                    'available' => 0,
                ]);
            }

            $movStmt->execute([$batchId, -$take, $orderItemId, $actorId]);
            $deductions[] = [
                'batch_id'    => $batchId,
                'expiry_date' => $batch['expiry_date'],
                'deducted'    => $take,
            ];
            $remaining -= $take;
        }

        if ($remaining > 0) {
            throw new ApiException(409, 'OUT_OF_STOCK', 'Không đủ hàng', [
                'sku_id'    => $skuId,
                'available' => $qtyNeeded - $remaining,
            ]);
        }

        return $deductions;
    }

    /**
     * Hàm thuần (unit-testable) sắp xếp danh sách đợt theo FEFO.
     * @param array<int, array<string, mixed>> $batches
     * @return array<int, array<string, mixed>>
     */
    public static function sortBatchesFefo(array $batches): array
    {
        usort($batches, function (array $a, array $b): int {
            $ea = $a['expiry_date'] ?? null;
            $eb = $b['expiry_date'] ?? null;
            if ($ea === null && $eb === null) {
                return ((int)$a['batch_id']) <=> ((int)$b['batch_id']);
            }
            if ($ea === null) {
                return 1; // Không có hạn xếp sau cùng
            }
            if ($eb === null) {
                return -1;
            }
            $cmp = strcmp((string)$ea, (string)$eb);
            return $cmp !== 0 ? $cmp : (((int)$a['batch_id']) <=> ((int)$b['batch_id']));
        });
        return $batches;
    }

    /**
     * Lập phiếu nhập kho nháp (US-14).
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function createReceipt(int $actorId, array $data): array
    {
        $deliveryNo = trim((string)($data['delivery_note_no'] ?? ''));
        $lines      = $data['lines'] ?? [];

        if ($deliveryNo === '') {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập số phiếu giao');
        }
        if (!is_array($lines) || count($lines) === 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Phiếu nhập phải có ít nhất một dòng hàng');
        }

        // Kiểm tra trùng số phiếu giao (AC14.4)
        $chk = $this->pdo->prepare("SELECT receipt_id FROM goods_receipt WHERE delivery_note_no = ?");
        $chk->execute([$deliveryNo]);
        if ($chk->fetchColumn()) {
            throw new ApiException(409, 'DUPLICATE_DELIVERY_NOTE', 'Đã nhập trước đó');
        }

        $validatedLines = $this->validateReceiptLines($lines, false);

        $this->pdo->beginTransaction();
        try {
            $ins = $this->pdo->prepare("
                INSERT INTO goods_receipt (delivery_note_no, status, created_by)
                VALUES (?, 'DRAFT', ?)
            ");
            $ins->execute([$deliveryNo, $actorId]);
            $receiptId = (int)$this->pdo->lastInsertId();

            $insLine = $this->pdo->prepare("
                INSERT INTO goods_receipt_line (receipt_id, sku_id, quantity, expiry_date)
                VALUES (?, ?, ?, ?)
            ");
            foreach ($validatedLines as $line) {
                $insLine->execute([$receiptId, $line['sku_id'], $line['quantity'], $line['expiry_date']]);
            }

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }

        return $this->getReceiptById($receiptId);
    }

    /**
     * Sửa phiếu nhập khi còn DRAFT.
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function updateReceipt(int $receiptId, array $data): array
    {
        $existing = $this->getReceiptById($receiptId);
        if ($existing['status'] !== 'DRAFT') {
            throw new ApiException(409, 'RECEIPT_ALREADY_CONFIRMED', 'Phiếu nhập đã xác nhận, không thể chỉnh sửa');
        }

        $deliveryNo = isset($data['delivery_note_no']) ? trim((string)$data['delivery_note_no']) : $existing['delivery_note_no'];
        if ($deliveryNo === '') {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Số phiếu giao không được để trống');
        }

        if ($deliveryNo !== $existing['delivery_note_no']) {
            $chk = $this->pdo->prepare("SELECT receipt_id FROM goods_receipt WHERE delivery_note_no = ? AND receipt_id <> ?");
            $chk->execute([$deliveryNo, $receiptId]);
            if ($chk->fetchColumn()) {
                throw new ApiException(409, 'DUPLICATE_DELIVERY_NOTE', 'Đã nhập trước đó');
            }
        }

        $lines = $data['lines'] ?? null;
        $validatedLines = $lines !== null ? $this->validateReceiptLines($lines, false) : null;

        $this->pdo->beginTransaction();
        try {
            $this->pdo->prepare("UPDATE goods_receipt SET delivery_note_no = ? WHERE receipt_id = ?")
                ->execute([$deliveryNo, $receiptId]);

            if ($validatedLines !== null) {
                $this->pdo->prepare("DELETE FROM goods_receipt_line WHERE receipt_id = ?")->execute([$receiptId]);
                $insLine = $this->pdo->prepare("
                    INSERT INTO goods_receipt_line (receipt_id, sku_id, quantity, expiry_date)
                    VALUES (?, ?, ?, ?)
                ");
                foreach ($validatedLines as $line) {
                    $insLine->execute([$receiptId, $line['sku_id'], $line['quantity'], $line['expiry_date']]);
                }
            }

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }

        return $this->getReceiptById($receiptId);
    }

    /**
     * Xác nhận phiếu nhập trong một giao dịch (AC14.1–AC14.6).
     * @return array<string, mixed>
     */
    public function confirmReceipt(int $actorId, int $receiptId): array
    {
        $this->pdo->beginTransaction();
        try {
            $stmt = $this->pdo->prepare("SELECT * FROM goods_receipt WHERE receipt_id = ? FOR UPDATE");
            $stmt->execute([$receiptId]);
            $receipt = $stmt->fetch();
            if (!$receipt) {
                throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy phiếu nhập');
            }
            if ($receipt['status'] === 'CONFIRMED') {
                throw new ApiException(409, 'DUPLICATE_DELIVERY_NOTE', 'Đã nhập trước đó');
            }

            $linesStmt = $this->pdo->prepare("
                SELECT l.*, s.sku_name, s.has_expiry
                FROM goods_receipt_line l
                JOIN sku s ON s.sku_id = l.sku_id
                WHERE l.receipt_id = ?
                ORDER BY l.line_id ASC
            ");
            $linesStmt->execute([$receiptId]);
            $lines = $linesStmt->fetchAll();

            if (empty($lines)) {
                throw new ApiException(400, 'VALIDATION_ERROR', 'Phiếu nhập phải có ít nhất một dòng hàng');
            }

            $today = (new DateTimeImmutable('today'))->format('Y-m-d');

            foreach ($lines as $idx => $line) {
                $skuId     = (int)$line['sku_id'];
                $hasExpiry = (bool)$line['has_expiry'];
                $qty       = (int)$line['quantity'];
                $expDate   = $line['expiry_date'];

                if ($hasExpiry) {
                    if ($expDate === null || $expDate === '') {
                        throw new ApiException(400, 'MISSING_EXPIRY', "Dòng " . ($idx + 1) . " ({$line['sku_name']}) bắt buộc phải nhập hạn sử dụng", [
                            'line_index' => $idx,
                            'line_id'    => (int)$line['line_id'],
                            'sku_id'     => $skuId,
                            'field'      => 'expiry_date',
                        ]);
                    }
                    if ($expDate <= $today) {
                        throw new ApiException(409, 'EXPIRED_STOCK', 'Hàng đã hết hạn', [
                            'line_index'  => $idx,
                            'sku_id'      => $skuId,
                            'expiry_date' => $expDate,
                        ]);
                    }
                } else {
                    $expDate = null;
                }

                // Tìm hoặc tạo đợt hàng (cùng SKU và cùng HSD thì gộp)
                if ($expDate === null) {
                    $bStmt = $this->pdo->prepare("SELECT batch_id FROM batch WHERE sku_id = ? AND expiry_date IS NULL FOR UPDATE");
                    $bStmt->execute([$skuId]);
                } else {
                    $bStmt = $this->pdo->prepare("SELECT batch_id FROM batch WHERE sku_id = ? AND expiry_date = ? FOR UPDATE");
                    $bStmt->execute([$skuId, $expDate]);
                }
                $batchId = $bStmt->fetchColumn();

                if ($batchId) {
                    $batchId = (int)$batchId;
                    $this->pdo->prepare("UPDATE batch SET qty_on_hand = qty_on_hand + ?, version = version + 1 WHERE batch_id = ?")
                        ->execute([$qty, $batchId]);
                } else {
                    $this->pdo->prepare("INSERT INTO batch (sku_id, expiry_date, qty_on_hand) VALUES (?, ?, ?)")
                        ->execute([$skuId, $expDate, $qty]);
                    $batchId = (int)$this->pdo->lastInsertId();
                }

                $this->pdo->prepare("UPDATE goods_receipt_line SET batch_id = ?, expiry_date = ? WHERE line_id = ?")
                    ->execute([$batchId, $expDate, (int)$line['line_id']]);

                $this->pdo->prepare("
                    INSERT INTO stock_movement (batch_id, movement_type, qty_change, receipt_line_id, created_by)
                    VALUES (?, 'RECEIPT', ?, ?, ?)
                ")->execute([$batchId, $qty, (int)$line['line_id'], $actorId]);
            }

            $this->pdo->prepare("
                UPDATE goods_receipt
                SET status = 'CONFIRMED', confirmed_at = CURRENT_TIMESTAMP(3)
                WHERE receipt_id = ?
            ")->execute([$receiptId]);

            $this->pdo->commit();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return $this->getReceiptById($receiptId);
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, total: int}
     */
    public function listReceipts(int $page = 1, int $size = 20): array
    {
        $page = max(1, $page);
        $size = max(1, min(100, $size));
        $offset = ($page - 1) * $size;

        $total = (int)$this->pdo->query("SELECT COUNT(*) FROM goods_receipt")->fetchColumn();
        $rows = $this->pdo->query("
            SELECT gr.*, u.full_name AS created_by_name,
                   (SELECT COUNT(*) FROM goods_receipt_line l WHERE l.receipt_id = gr.receipt_id) AS line_count,
                   (SELECT COALESCE(SUM(l.quantity), 0) FROM goods_receipt_line l WHERE l.receipt_id = gr.receipt_id) AS total_qty
            FROM goods_receipt gr
            JOIN user_account u ON u.user_id = gr.created_by
            ORDER BY gr.receipt_id DESC
            LIMIT {$size} OFFSET {$offset}
        ")->fetchAll();

        $items = array_map(fn($r) => [
            'receipt_id'       => (int)$r['receipt_id'],
            'delivery_note_no' => $r['delivery_note_no'],
            'status'           => $r['status'],
            'created_by'       => (int)$r['created_by'],
            'created_by_name'  => $r['created_by_name'],
            'line_count'       => (int)$r['line_count'],
            'total_qty'        => (int)$r['total_qty'],
            'created_at'       => Response::isoDateTime($r['created_at']),
            'confirmed_at'     => Response::isoDateTime($r['confirmed_at']),
        ], $rows);

        return ['items' => $items, 'total' => $total];
    }

    /**
     * @return array<string, mixed>
     */
    public function getReceiptById(int $receiptId): array
    {
        $stmt = $this->pdo->prepare("
            SELECT gr.*, u.full_name AS created_by_name
            FROM goods_receipt gr
            JOIN user_account u ON u.user_id = gr.created_by
            WHERE gr.receipt_id = ?
        ");
        $stmt->execute([$receiptId]);
        $r = $stmt->fetch();
        if (!$r) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy phiếu nhập');
        }

        $lStmt = $this->pdo->prepare("
            SELECT l.*, s.sku_name, s.barcode, s.internal_code, s.unit, s.has_expiry
            FROM goods_receipt_line l
            JOIN sku s ON s.sku_id = l.sku_id
            WHERE l.receipt_id = ?
            ORDER BY l.line_id ASC
        ");
        $lStmt->execute([$receiptId]);
        $lines = array_map(fn($l) => [
            'line_id'       => (int)$l['line_id'],
            'sku_id'        => (int)$l['sku_id'],
            'sku_name'      => $l['sku_name'],
            'barcode'       => $l['barcode'],
            'internal_code' => $l['internal_code'],
            'unit'          => $l['unit'],
            'has_expiry'    => (bool)$l['has_expiry'],
            'batch_id'      => $l['batch_id'] !== null ? (int)$l['batch_id'] : null,
            'quantity'      => (int)$l['quantity'],
            'expiry_date'   => $l['expiry_date'],
        ], $lStmt->fetchAll());

        return [
            'receipt_id'       => (int)$r['receipt_id'],
            'delivery_note_no' => $r['delivery_note_no'],
            'status'           => $r['status'],
            'created_by'       => (int)$r['created_by'],
            'created_by_name'  => $r['created_by_name'],
            'created_at'       => Response::isoDateTime($r['created_at']),
            'confirmed_at'     => Response::isoDateTime($r['confirmed_at']),
            'lines'            => $lines,
        ];
    }

    /**
     * GET /inventory — Tồn hiện tại theo SKU và từng đợt (chỉ đọc).
     * @return array{items: array<int, array<string, mixed>>, total: int}
     */
    public function getInventory(string $q = '', int $page = 1, int $size = 50): array
    {
        $page = max(1, $page);
        $size = max(1, min(200, $size));
        $offset = ($page - 1) * $size;

        $where = [];
        $params = [];
        if ($q !== '') {
            $where[] = "(s.sku_name LIKE ? OR s.barcode LIKE ? OR s.internal_code LIKE ?)";
            $like = "%{$q}%";
            $params = [$like, $like, $like];
        }
        $whereSql = $where ? 'WHERE ' . implode(' AND ', $where) : '';

        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM sku s {$whereSql}");
        $countStmt->execute($params);
        $total = (int)$countStmt->fetchColumn();

        $stmt = $this->pdo->prepare("
            SELECT s.sku_id, s.sku_name, s.barcode, s.internal_code, s.unit, s.price, s.has_expiry, s.status,
                   s.min_stock, c.category_name, c.min_stock_default, c.near_expiry_days
            FROM sku s
            JOIN category c ON c.category_id = s.category_id
            {$whereSql}
            ORDER BY s.sku_id ASC
            LIMIT {$size} OFFSET {$offset}
        ");
        $stmt->execute($params);
        $skus = $stmt->fetchAll();

        $skuIds = array_map(fn($s) => (int)$s['sku_id'], $skus);
        $batchesBySku = [];
        $today = (new DateTimeImmutable('today'))->format('Y-m-d');

        if (!empty($skuIds)) {
            $placeholders = implode(',', array_fill(0, count($skuIds), '?'));
            $bStmt = $this->pdo->prepare("
                SELECT batch_id, sku_id, expiry_date, qty_on_hand, version, created_at
                FROM batch
                WHERE sku_id IN ({$placeholders})
                ORDER BY (expiry_date IS NULL) ASC, expiry_date ASC, batch_id ASC
            ");
            $bStmt->execute($skuIds);
            foreach ($bStmt->fetchAll() as $b) {
                $isExpired = ($b['expiry_date'] !== null && $b['expiry_date'] <= $today);
                $batchesBySku[(int)$b['sku_id']][] = [
                    'batch_id'    => (int)$b['batch_id'],
                    'expiry_date' => $b['expiry_date'],
                    'qty_on_hand' => (int)$b['qty_on_hand'],
                    'is_expired'  => $isExpired,
                    'created_at'  => Response::isoDateTime($b['created_at']),
                ];
            }
        }

        $items = [];
        foreach ($skus as $s) {
            $sid = (int)$s['sku_id'];
            $batches = $batchesBySku[$sid] ?? [];
            $available = 0;
            $expiredQty = 0;
            foreach ($batches as $b) {
                if ($b['is_expired']) {
                    $expiredQty += $b['qty_on_hand'];
                } else {
                    $available += $b['qty_on_hand'];
                }
            }
            $reserved = $this->getQrReservedQty($sid, null, false);
            $items[] = [
                'sku_id'           => $sid,
                'sku_name'         => $s['sku_name'],
                'barcode'          => $s['barcode'],
                'internal_code'    => $s['internal_code'],
                'unit'             => $s['unit'],
                'price'            => (int)$s['price'],
                'category_name'    => $s['category_name'],
                'near_expiry_days' => (int)$s['near_expiry_days'],
                'min_stock'        => $s['min_stock'] !== null ? (int)$s['min_stock'] : (int)$s['min_stock_default'],
                'has_expiry'       => (bool)$s['has_expiry'],
                'status'           => $s['status'],
                'reserved_qty'     => $reserved,
                'available_qty'    => max(0, $available - $reserved),
                'expired_qty'      => $expiredQty,
                'batches'          => $batches,
            ];
        }

        return ['items' => $items, 'total' => $total];
    }

    /**
     * Lịch sử biến động tồn kho của 1 SKU (US-17, FR-17).
     * Đảm bảo tồn hiện tại = tổng tất cả qty_change của SKU.
     * @return array<string, mixed>
     */
    public function getStockMovements(int $skuId, ?int $batchId = null): array
    {
        $skuStmt = $this->pdo->prepare("SELECT sku_id, sku_name, barcode, internal_code, unit FROM sku WHERE sku_id = ?");
        $skuStmt->execute([$skuId]);
        $sku = $skuStmt->fetch();
        if (!$sku) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy sản phẩm');
        }

        $where = ["b.sku_id = ?"];
        $params = [$skuId];
        if ($batchId !== null && $batchId > 0) {
            $where[] = "sm.batch_id = ?";
            $params[] = $batchId;
        }
        $whereSql = implode(' AND ', $where);

        $stmt = $this->pdo->prepare("
            SELECT sm.movement_id, sm.batch_id, sm.movement_type, sm.qty_change,
                   sm.receipt_line_id, sm.order_item_id, sm.adjustment_id, sm.created_at,
                   b.expiry_date,
                   u.full_name AS actor_name,
                   gr.delivery_note_no,
                   so.ref_code AS order_ref_code,
                   sa.reason_type AS adjust_reason_type,
                   sa.reason_note AS adjust_reason_note
            FROM stock_movement sm
            JOIN batch b ON b.batch_id = sm.batch_id
            LEFT JOIN user_account u ON u.user_id = sm.created_by
            LEFT JOIN goods_receipt_line grl ON grl.line_id = sm.receipt_line_id
            LEFT JOIN goods_receipt gr ON gr.receipt_id = grl.receipt_id
            LEFT JOIN order_item oi ON oi.order_item_id = sm.order_item_id
            LEFT JOIN sales_order so ON so.order_id = oi.order_id
            LEFT JOIN stock_adjustment sa ON sa.adjustment_id = sm.adjustment_id
            WHERE {$whereSql}
            ORDER BY sm.movement_id ASC
        ");
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $running = 0;
        $items = [];
        foreach ($rows as $r) {
            $chg = (int)$r['qty_change'];
            $running += $chg;
            $docRef = '—';
            $note = null;
            if ($r['movement_type'] === 'RECEIPT') {
                $docRef = 'PN: ' . ($r['delivery_note_no'] ?? ('#' . $r['receipt_line_id']));
            } elseif ($r['movement_type'] === 'SALE') {
                $docRef = 'ĐH: ' . ($r['order_ref_code'] ?? ('#' . $r['order_item_id']));
            } elseif ($r['movement_type'] === 'ADJUST') {
                $docRef = 'ĐC: #' . $r['adjustment_id'];
                $note = trim(($r['adjust_reason_type'] ?? '') . ($r['adjust_reason_note'] ? ': ' . $r['adjust_reason_note'] : ''));
            }

            $items[] = [
                'movement_id'   => (int)$r['movement_id'],
                'batch_id'      => (int)$r['batch_id'],
                'expiry_date'   => $r['expiry_date'],
                'movement_type' => $r['movement_type'],
                'qty_change'    => $chg,
                'balance_after' => $running,
                'document_ref'  => $docRef,
                'note'          => $note,
                'actor_name'    => $r['actor_name'] ?? 'Hệ thống (Webhook)',
                'created_at'    => Response::isoDateTime($r['created_at']),
            ];
        }

        // Trả mới nhất lên đầu nhưng vẫn giữ đúng balance_after lũy kế
        $itemsDesc = array_reverse($items);

        $sumBatchStmt = $this->pdo->prepare("SELECT COALESCE(SUM(qty_on_hand), 0) FROM batch WHERE sku_id = ?");
        $sumBatchStmt->execute([$skuId]);
        $currentTotalOnHand = (int)$sumBatchStmt->fetchColumn();

        return [
            'sku'                   => $sku,
            'current_total_on_hand' => $currentTotalOnHand,
            'available_qty'         => $this->getAvailableQty($skuId),
            'sum_of_movements'      => $running,
            'items'                 => $itemsDesc,
            'total'                 => count($itemsDesc),
        ];
    }

    /**
     * @param array<int, mixed> $lines
     * @return array<int, array{sku_id: int, quantity: int, expiry_date: ?string}>
     */
    private function validateReceiptLines(array $lines, bool $strictExpiry): array
    {
        if (count($lines) === 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Phiếu nhập phải có ít nhất một dòng hàng');
        }
        $today = (new DateTimeImmutable('today'))->format('Y-m-d');
        $result = [];

        $skuStmt = $this->pdo->prepare("SELECT sku_id, sku_name, has_expiry FROM sku WHERE sku_id = ?");

        foreach ($lines as $idx => $line) {
            if (!is_array($line)) {
                throw new ApiException(400, 'VALIDATION_ERROR', 'Dòng phiếu nhập không hợp lệ');
            }
            $skuId = (int)($line['sku_id'] ?? 0);
            $qty   = (int)($line['quantity'] ?? 0);
            $exp   = isset($line['expiry_date']) && trim((string)$line['expiry_date']) !== ''
                ? trim((string)$line['expiry_date'])
                : null;

            $skuStmt->execute([$skuId]);
            $sku = $skuStmt->fetch();
            if (!$sku) {
                throw new ApiException(404, 'BARCODE_NOT_FOUND', 'Mã chưa có trong danh mục');
            }
            if ($qty <= 0) {
                throw new ApiException(400, 'VALIDATION_ERROR', "Số lượng dòng " . ($idx + 1) . " phải lớn hơn 0");
            }
            if ($exp !== null && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $exp)) {
                throw new ApiException(400, 'VALIDATION_ERROR', "Định dạng ngày HSD không hợp lệ ở dòng " . ($idx + 1));
            }
            if ((bool)$sku['has_expiry']) {
                if ($exp === null) {
                    throw new ApiException(400, 'MISSING_EXPIRY', "Dòng " . ($idx + 1) . " ({$sku['sku_name']}) thiếu hạn sử dụng", [
                        'line_index' => $idx,
                        'sku_id'     => $skuId,
                        'field'      => 'expiry_date',
                    ]);
                }
                if ($exp <= $today) {
                    throw new ApiException(409, 'EXPIRED_STOCK', 'Hàng đã hết hạn', [
                        'line_index'  => $idx,
                        'sku_id'      => $skuId,
                        'expiry_date' => $exp,
                    ]);
                }
            } else {
                $exp = null;
            }

            $result[] = [
                'sku_id'      => $skuId,
                'quantity'    => $qty,
                'expiry_date' => $exp,
            ];
        }

        return $result;
    }
}
