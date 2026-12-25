<?php
declare(strict_types=1);

namespace App\Inventory;

use App\Audit\AuditService;
use App\Common\ApiException;
use App\Common\Cache;
use App\Common\Response;
use PDO;

/**
 * Dịch vụ đề xuất và phê duyệt điều chỉnh tồn kho (US-16, FR-16, BR-08).
 */
final class StockAdjustmentService
{
    private PDO $pdo;
    private AuditService $audit;

    public function __construct(PDO $pdo, AuditService $audit)
    {
        $this->pdo   = $pdo;
        $this->audit = $audit;
    }

    /**
     * Nhân viên kho đề xuất điều chỉnh tồn (lưu PENDING, chưa đổi tồn).
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function propose(int $actorId, array $data): array
    {
        $batchId    = (int)($data['batch_id'] ?? 0);
        $qtyDiff    = isset($data['qty_diff']) && is_numeric($data['qty_diff']) ? (int)$data['qty_diff'] : 0;
        $reasonType = strtoupper(trim((string)($data['reason_type'] ?? '')));
        $reasonNote = trim((string)($data['reason_note'] ?? ''));

        if ($batchId <= 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng chọn đợt hàng cần điều chỉnh');
        }
        if ($qtyDiff === 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Số lượng điều chỉnh phải khác 0');
        }
        if (!in_array($reasonType, ['STOCKTAKE', 'EXPIRED', 'DAMAGED'], true)) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Loại lý do phải là STOCKTAKE, EXPIRED hoặc DAMAGED');
        }
        if ($reasonNote === '') {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập lý do điều chỉnh tồn');
        }

        $bStmt = $this->pdo->prepare("SELECT batch_id, qty_on_hand FROM batch WHERE batch_id = ?");
        $bStmt->execute([$batchId]);
        $batch = $bStmt->fetch();
        if (!$batch) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đợt hàng');
        }
        if ((int)$batch['qty_on_hand'] + $qtyDiff < 0) {
            throw new ApiException(409, 'OUT_OF_STOCK', 'Số lượng điều chỉnh giảm vượt quá tồn hiện tại của đợt hàng', [
                'batch_id'    => $batchId,
                'qty_on_hand' => (int)$batch['qty_on_hand'],
            ]);
        }

        $ins = $this->pdo->prepare("
            INSERT INTO stock_adjustment (batch_id, qty_diff, reason_type, reason_note, status, proposed_by)
            VALUES (?, ?, ?, ?, 'PENDING', ?)
        ");
        $ins->execute([$batchId, $qtyDiff, $reasonType, $reasonNote, $actorId]);
        $id = (int)$this->pdo->lastInsertId();

        return $this->getById($id);
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, total: int}
     */
    public function list(string $status = ''): array
    {
        $where = '';
        $params = [];
        if ($status !== '' && in_array(strtoupper($status), ['PENDING', 'APPROVED', 'REJECTED'], true)) {
            $where = 'WHERE sa.status = ?';
            $params[] = strtoupper($status);
        }

        $stmt = $this->pdo->prepare("
            SELECT sa.*, b.sku_id, b.expiry_date, b.qty_on_hand,
                   s.sku_name, s.barcode, s.internal_code, s.unit,
                   up.full_name AS proposed_by_name,
                   ud.full_name AS decided_by_name
            FROM stock_adjustment sa
            JOIN batch b ON b.batch_id = sa.batch_id
            JOIN sku s ON s.sku_id = b.sku_id
            JOIN user_account up ON up.user_id = sa.proposed_by
            LEFT JOIN user_account ud ON ud.user_id = sa.decided_by
            {$where}
            ORDER BY (sa.status = 'PENDING') DESC, sa.adjustment_id DESC
            LIMIT 200
        ");
        $stmt->execute($params);
        $items = array_map([$this, 'formatRow'], $stmt->fetchAll());
        return ['items' => $items, 'total' => count($items)];
    }

    /**
     * Chủ cửa hàng duyệt phiếu điều chỉnh tồn (ACID: cập nhật BATCH + STOCK_MOVEMENT + AUDIT_LOG).
     * @return array<string, mixed>
     */
    public function approve(int $ownerId, int $adjustmentId, string $decisionNote = ''): array
    {
        $this->pdo->beginTransaction();
        try {
            $stmt = $this->pdo->prepare("SELECT * FROM stock_adjustment WHERE adjustment_id = ? FOR UPDATE");
            $stmt->execute([$adjustmentId]);
            $adj = $stmt->fetch();
            if (!$adj) {
                throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy phiếu điều chỉnh tồn');
            }
            if ($adj['status'] !== 'PENDING') {
                throw new ApiException(409, 'ADJUSTMENT_ALREADY_DECIDED', 'Phiếu điều chỉnh này đã được xử lý trước đó');
            }

            $batchId = (int)$adj['batch_id'];
            $qtyDiff = (int)$adj['qty_diff'];

            $bStmt = $this->pdo->prepare("SELECT batch_id, qty_on_hand FROM batch WHERE batch_id = ? FOR UPDATE");
            $bStmt->execute([$batchId]);
            $batch = $bStmt->fetch();
            $oldQty = (int)$batch['qty_on_hand'];
            $newQty = $oldQty + $qtyDiff;

            if ($newQty < 0) {
                throw new ApiException(409, 'OUT_OF_STOCK', 'Không đủ tồn trong đợt hàng để duyệt điều chỉnh giảm', [
                    'batch_id'    => $batchId,
                    'qty_on_hand' => $oldQty,
                    'qty_diff'    => $qtyDiff,
                ]);
            }

            $this->pdo->prepare("UPDATE batch SET qty_on_hand = ?, version = version + 1 WHERE batch_id = ?")
                ->execute([$newQty, $batchId]);

            $this->pdo->prepare("
                INSERT INTO stock_movement (batch_id, movement_type, qty_change, adjustment_id, created_by)
                VALUES (?, 'ADJUST', ?, ?, ?)
            ")->execute([$batchId, $qtyDiff, $adjustmentId, $ownerId]);

            $this->pdo->prepare("
                UPDATE stock_adjustment
                SET status = 'APPROVED', decided_by = ?, decided_at = CURRENT_TIMESTAMP(3), decision_note = ?
                WHERE adjustment_id = ?
            ")->execute([$ownerId, $decisionNote !== '' ? $decisionNote : null, $adjustmentId]);

            $this->audit->log(
                $ownerId,
                'STOCK_APPROVE',
                'STOCK_ADJUSTMENT',
                $adjustmentId,
                ['batch_id' => $batchId, 'qty_on_hand' => $oldQty, 'status' => 'PENDING'],
                ['batch_id' => $batchId, 'qty_on_hand' => $newQty, 'qty_diff' => $qtyDiff, 'status' => 'APPROVED'],
                $decisionNote !== '' ? $decisionNote : $adj['reason_note']
            );

            $this->pdo->commit();
            Cache::invalidateReportCaches();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return $this->getById($adjustmentId);
    }

    /**
     * Chủ cửa hàng từ chối phiếu điều chỉnh tồn (tồn không đổi, ghi AUDIT_LOG).
     * @return array<string, mixed>
     */
    public function reject(int $ownerId, int $adjustmentId, string $decisionNote): array
    {
        $decisionNote = trim($decisionNote);
        if ($decisionNote === '') {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập lý do từ chối phiếu điều chỉnh');
        }

        $this->pdo->beginTransaction();
        try {
            $stmt = $this->pdo->prepare("SELECT * FROM stock_adjustment WHERE adjustment_id = ? FOR UPDATE");
            $stmt->execute([$adjustmentId]);
            $adj = $stmt->fetch();
            if (!$adj) {
                throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy phiếu điều chỉnh tồn');
            }
            if ($adj['status'] !== 'PENDING') {
                throw new ApiException(409, 'ADJUSTMENT_ALREADY_DECIDED', 'Phiếu điều chỉnh này đã được xử lý trước đó');
            }

            $this->pdo->prepare("
                UPDATE stock_adjustment
                SET status = 'REJECTED', decided_by = ?, decided_at = CURRENT_TIMESTAMP(3), decision_note = ?
                WHERE adjustment_id = ?
            ")->execute([$ownerId, $decisionNote, $adjustmentId]);

            $this->audit->log(
                $ownerId,
                'STOCK_REJECT',
                'STOCK_ADJUSTMENT',
                $adjustmentId,
                ['status' => 'PENDING', 'qty_diff' => (int)$adj['qty_diff']],
                ['status' => 'REJECTED'],
                $decisionNote
            );

            $this->pdo->commit();
            Cache::invalidateReportCaches();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return $this->getById($adjustmentId);
    }

    /**
     * @return array<string, mixed>
     */
    public function getById(int $adjustmentId): array
    {
        $stmt = $this->pdo->prepare("
            SELECT sa.*, b.sku_id, b.expiry_date, b.qty_on_hand,
                   s.sku_name, s.barcode, s.internal_code, s.unit,
                   up.full_name AS proposed_by_name,
                   ud.full_name AS decided_by_name
            FROM stock_adjustment sa
            JOIN batch b ON b.batch_id = sa.batch_id
            JOIN sku s ON s.sku_id = b.sku_id
            JOIN user_account up ON up.user_id = sa.proposed_by
            LEFT JOIN user_account ud ON ud.user_id = sa.decided_by
            WHERE sa.adjustment_id = ?
        ");
        $stmt->execute([$adjustmentId]);
        $row = $stmt->fetch();
        if (!$row) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy phiếu điều chỉnh tồn');
        }
        return $this->formatRow($row);
    }

    /**
     * @param array<string, mixed> $r
     * @return array<string, mixed>
     */
    private function formatRow(array $r): array
    {
        return [
            'adjustment_id'    => (int)$r['adjustment_id'],
            'batch_id'         => (int)$r['batch_id'],
            'sku_id'           => (int)$r['sku_id'],
            'sku_name'         => $r['sku_name'],
            'barcode'          => $r['barcode'],
            'internal_code'    => $r['internal_code'],
            'unit'             => $r['unit'],
            'expiry_date'      => $r['expiry_date'],
            'batch_qty_on_hand'=> (int)$r['qty_on_hand'],
            'qty_diff'         => (int)$r['qty_diff'],
            'reason_type'      => $r['reason_type'],
            'reason_note'      => $r['reason_note'],
            'status'           => $r['status'],
            'proposed_by'      => (int)$r['proposed_by'],
            'proposed_by_name' => $r['proposed_by_name'],
            'proposed_at'      => Response::isoDateTime($r['proposed_at']),
            'decided_by'       => $r['decided_by'] !== null ? (int)$r['decided_by'] : null,
            'decided_by_name'  => $r['decided_by_name'],
            'decided_at'       => Response::isoDateTime($r['decided_at']),
            'decision_note'    => $r['decision_note'],
        ];
    }
}
