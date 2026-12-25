<?php
declare(strict_types=1);

namespace App\Shift;

use App\Audit\AuditService;
use App\Common\ApiException;
use App\Common\Cache;
use App\Common\Env;
use App\Common\Response;
use PDO;

final class ShiftService
{
    private PDO $pdo;
    private AuditService $audit;

    public function __construct(PDO $pdo, AuditService $audit)
    {
        $this->pdo   = $pdo;
        $this->audit = $audit;
    }

    /**
     * Mở ca (AC9.2). Mỗi thu ngân chỉ mở 1 ca cùng lúc.
     * @return array<string, mixed>
     */
    public function openShift(int $cashierId, int $openingCash): array
    {
        if ($openingCash < 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Quỹ đầu ca phải lớn hơn hoặc bằng 0');
        }

        $chk = $this->pdo->prepare("SELECT shift_id FROM shift WHERE cashier_id = ? AND status = 'OPEN'");
        $chk->execute([$cashierId]);
        if ($chk->fetchColumn()) {
            throw new ApiException(409, 'SHIFT_ALREADY_OPEN', 'Bạn đang có một ca làm việc chưa đóng');
        }

        $ins = $this->pdo->prepare("
            INSERT INTO shift (cashier_id, opening_cash, status)
            VALUES (?, ?, 'OPEN')
        ");
        $ins->execute([$cashierId, $openingCash]);
        $shiftId = (int)$this->pdo->lastInsertId();

        return $this->getShiftById($shiftId);
    }

    /**
     * Lấy ca đang mở của thu ngân hiện tại kèm số liệu tiền mặt kỳ vọng (AC9.3).
     * @return array<string, mixed>
     */
    public function getCurrentShift(int $cashierId): array
    {
        $stmt = $this->pdo->prepare("
            SELECT shift_id FROM shift
            WHERE cashier_id = ? AND status = 'OPEN'
            LIMIT 1
        ");
        $stmt->execute([$cashierId]);
        $shiftId = $stmt->fetchColumn();
        if (!$shiftId) {
            throw new ApiException(404, 'SHIFT_NOT_OPEN', 'Bạn chưa mở ca làm việc');
        }
        return $this->getShiftById((int)$shiftId);
    }

    /**
     * Đóng ca và đối soát quỹ (AC9.3, AC9.4, AC9.5, BR-09).
     * @return array<string, mixed>
     */
    public function closeShift(int $actorId, int $shiftId, int $countedCash, bool $isOwner = false): array
    {
        if ($countedCash < 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Số tiền thực đếm phải lớn hơn hoặc bằng 0');
        }

        $threshold = Env::getInt('SHIFT_VARIANCE_THRESHOLD', 50000);

        $this->pdo->beginTransaction();
        try {
            $stmt = $this->pdo->prepare("SELECT * FROM shift WHERE shift_id = ? FOR UPDATE");
            $stmt->execute([$shiftId]);
            $shift = $stmt->fetch();
            if (!$shift) {
                throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy ca làm việc');
            }
            if ((int)$shift['cashier_id'] !== $actorId && !$isOwner) {
                throw new ApiException(403, 'FORBIDDEN', 'Không đủ quyền');
            }
            if ($shift['status'] !== 'OPEN') {
                throw new ApiException(409, 'SHIFT_NOT_OPEN', 'Ca làm việc này không còn ở trạng thái đang mở');
            }

            // Kiểm tra còn đơn QR đang chờ không (AD5)
            $qrChk = $this->pdo->prepare("
                SELECT COUNT(*) FROM sales_order
                WHERE shift_id = ? AND status = 'AWAITING_QR'
            ");
            $qrChk->execute([$shiftId]);
            if ((int)$qrChk->fetchColumn() > 0) {
                throw new ApiException(409, 'SHIFT_HAS_PENDING_QR', 'Còn đơn thanh toán QR đang chờ, vui lòng hoàn tất hoặc hủy trước khi đóng ca');
            }

            $totals = $this->computeShiftSales($shiftId);
            $expected = self::calculateExpectedCash((int)$shift['opening_cash'], $totals['cash_sales']);
            $variance = $countedCash - $expected;
            $newStatus = abs($variance) <= $threshold ? 'CLOSED' : 'PENDING_APPROVAL';

            $this->pdo->prepare("
                UPDATE shift
                SET closed_at = CURRENT_TIMESTAMP(3),
                    expected_cash = ?,
                    counted_cash = ?,
                    variance = ?,
                    status = ?
                WHERE shift_id = ?
            ")->execute([$expected, $countedCash, $variance, $newStatus, $shiftId]);

            if ($variance !== 0) {
                $this->audit->log(
                    $actorId,
                    'SHIFT_VARIANCE',
                    'SHIFT',
                    $shiftId,
                    ['status' => 'OPEN'],
                    [
                        'status'        => $newStatus,
                        'expected_cash' => $expected,
                        'counted_cash'  => $countedCash,
                        'variance'      => $variance,
                        'threshold'     => $threshold,
                    ],
                    $newStatus === 'PENDING_APPROVAL'
                        ? 'Chênh lệch quỹ vượt ngưỡng, chờ Chủ cửa hàng xác nhận'
                        : 'Chênh lệch quỹ trong ngưỡng cho phép'
                );
            }

            $this->pdo->commit();
            Cache::invalidateReportCaches();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return $this->getShiftById($shiftId);
    }

    /**
     * Chủ cửa hàng xác nhận ca có chênh lệch vượt ngưỡng (AC9.5).
     * @return array<string, mixed>
     */
    public function approveShift(int $ownerId, int $shiftId, string $note = ''): array
    {
        $this->pdo->beginTransaction();
        try {
            $stmt = $this->pdo->prepare("SELECT * FROM shift WHERE shift_id = ? FOR UPDATE");
            $stmt->execute([$shiftId]);
            $shift = $stmt->fetch();
            if (!$shift) {
                throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy ca làm việc');
            }
            if ($shift['status'] !== 'PENDING_APPROVAL') {
                throw new ApiException(409, 'SHIFT_NOT_PENDING_APPROVAL', 'Ca làm việc không ở trạng thái chờ xác nhận');
            }

            $this->pdo->prepare("
                UPDATE shift
                SET status = 'CLOSED', approved_by = ?, approved_at = CURRENT_TIMESTAMP(3)
                WHERE shift_id = ?
            ")->execute([$ownerId, $shiftId]);

            $this->audit->log(
                $ownerId,
                'SHIFT_APPROVE',
                'SHIFT',
                $shiftId,
                ['status' => 'PENDING_APPROVAL', 'variance' => (int)$shift['variance']],
                ['status' => 'CLOSED', 'approved_by' => $ownerId],
                $note !== '' ? $note : 'Chủ cửa hàng xác nhận đóng ca chênh lệch quỹ'
            );

            $this->pdo->commit();
            Cache::invalidateReportCaches();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return $this->getShiftById($shiftId);
    }

    /**
     * Danh sách ca làm việc (lọc theo status, dành cho Chủ cửa hàng hoặc xem lịch sử ca).
     * @return array{items: array<int, array<string, mixed>>, total: int}
     */
    public function listShifts(string $status = '', ?int $cashierId = null): array
    {
        $where = [];
        $params = [];
        if ($status !== '' && in_array(strtoupper($status), ['OPEN', 'PENDING_APPROVAL', 'CLOSED'], true)) {
            $where[] = "s.status = ?";
            $params[] = strtoupper($status);
        }
        if ($cashierId !== null) {
            $where[] = "s.cashier_id = ?";
            $params[] = $cashierId;
        }
        $whereSql = $where ? 'WHERE ' . implode(' AND ', $where) : '';

        $stmt = $this->pdo->prepare("
            SELECT s.shift_id
            FROM shift s
            {$whereSql}
            ORDER BY s.shift_id DESC
            LIMIT 100
        ");
        $stmt->execute($params);
        $ids = $stmt->fetchAll(PDO::FETCH_COLUMN);

        $items = array_map(fn($id) => $this->getShiftById((int)$id), $ids);
        return ['items' => $items, 'total' => count($items)];
    }

    /**
     * @return array<string, mixed>
     */
    public function getShiftById(int $shiftId): array
    {
        $stmt = $this->pdo->prepare("
            SELECT s.*, u.full_name AS cashier_name, u.username AS cashier_username,
                   ap.full_name AS approved_by_name
            FROM shift s
            JOIN user_account u ON u.user_id = s.cashier_id
            LEFT JOIN user_account ap ON ap.user_id = s.approved_by
            WHERE s.shift_id = ?
        ");
        $stmt->execute([$shiftId]);
        $s = $stmt->fetch();
        if (!$s) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy ca làm việc');
        }

        $totals = $this->computeShiftSales($shiftId);
        $expectedSoFar = self::calculateExpectedCash((int)$s['opening_cash'], $totals['cash_sales']);

        return [
            'shift_id'              => (int)$s['shift_id'],
            'cashier_id'            => (int)$s['cashier_id'],
            'cashier_name'          => $s['cashier_name'],
            'cashier_username'      => $s['cashier_username'],
            'opened_at'             => Response::isoDateTime($s['opened_at']),
            'opening_cash'          => (int)$s['opening_cash'],
            'closed_at'             => Response::isoDateTime($s['closed_at']),
            'cash_sales'            => $totals['cash_sales'],
            'qr_sales'              => $totals['qr_sales'],
            'paid_orders_count'     => $totals['paid_orders_count'],
            'expected_cash_so_far'  => $expectedSoFar,
            'expected_cash'         => $s['expected_cash'] !== null ? (int)$s['expected_cash'] : null,
            'counted_cash'          => $s['counted_cash'] !== null ? (int)$s['counted_cash'] : null,
            'variance'              => $s['variance'] !== null ? (int)$s['variance'] : null,
            'variance_threshold'    => Env::getInt('SHIFT_VARIANCE_THRESHOLD', 50000),
            'status'                => $s['status'],
            'approved_by'           => $s['approved_by'] !== null ? (int)$s['approved_by'] : null,
            'approved_by_name'      => $s['approved_by_name'],
            'approved_at'           => Response::isoDateTime($s['approved_at']),
        ];
    }

    /**
     * @return array{cash_sales: int, qr_sales: int, paid_orders_count: int}
     */
    private function computeShiftSales(int $shiftId): array
    {
        $stmt = $this->pdo->prepare("
            SELECT
                COALESCE(SUM(CASE WHEN p.method = 'CASH' THEN p.amount ELSE 0 END), 0) AS cash_sales,
                COALESCE(SUM(CASE WHEN p.method = 'QR' THEN p.amount ELSE 0 END), 0) AS qr_sales,
                COUNT(DISTINCT p.order_id) AS paid_orders_count
            FROM payment p
            JOIN sales_order o ON o.order_id = p.order_id
            WHERE o.shift_id = ? AND p.status = 'SUCCESS'
        ");
        $stmt->execute([$shiftId]);
        $row = $stmt->fetch();
        return [
            'cash_sales'        => (int)$row['cash_sales'],
            'qr_sales'          => (int)$row['qr_sales'],
            'paid_orders_count' => (int)$row['paid_orders_count'],
        ];
    }

    public static function calculateExpectedCash(int $openingCash, int $cashSales): int
    {
        return $openingCash + $cashSales;
    }
}
