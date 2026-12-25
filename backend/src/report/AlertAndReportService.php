<?php
declare(strict_types=1);

namespace App\Report;

use App\Common\ApiException;
use App\Common\Cache;
use App\Common\Response;
use App\Inventory\InventoryService;
use DateTimeImmutable;
use PDO;

/**
 * Dịch vụ Cảnh báo (US-18), Báo cáo doanh thu & đối soát QR (US-19),
 * Báo cáo tồn kho & hao hụt (US-20), Nhật ký thao tác (US-21), Xuất CSV (US-22).
 */
final class AlertAndReportService
{
    private PDO $pdo;
    private InventoryService $inventory;

    public function __construct(PDO $pdo, InventoryService $inventory)
    {
        $this->pdo       = $pdo;
        $this->inventory = $inventory;
    }

    /**
     * Cảnh báo tồn tối thiểu & đợt hàng cận hạn/hết hạn (US-18, FR-18, BR-12, G4).
     * @return array<string, mixed>
     */
    public function getAlerts(): array
    {
        $this->inventory->expireStaleQrPayments();
        return Cache::remember('alerts_all', 15, function (): array {
            // 1. SKU đang bán có tồn khả dụng < ngưỡng tối thiểu (ưu tiên sku.min_stock, rỗng dùng category.min_stock_default)
            $lowStmt = $this->pdo->query("
                SELECT s.sku_id, s.sku_name, s.barcode, s.internal_code, s.unit,
                       c.category_name,
                       COALESCE(s.min_stock, c.min_stock_default) AS min_stock_threshold,
                       COALESCE((
                           SELECT SUM(b.qty_on_hand) FROM batch b
                           WHERE b.sku_id = s.sku_id AND (b.expiry_date IS NULL OR b.expiry_date > CURRENT_DATE())
                       ), 0) AS valid_stock
                FROM sku s
                JOIN category c ON c.category_id = s.category_id
                WHERE s.status = 'ACTIVE'
                  AND COALESCE(s.min_stock, c.min_stock_default) > 0
                ORDER BY s.sku_id ASC
            ");

            $lowStock = [];
            foreach ($lowStmt->fetchAll() as $r) {
                $sid = (int)$r['sku_id'];
                $avail = max(0, (int)$r['valid_stock'] - $this->inventory->getQrReservedQty($sid, null, false));
                $threshold = (int)$r['min_stock_threshold'];
                if ($avail < $threshold) {
                    $lowStock[] = [
                        'sku_id'              => $sid,
                        'sku_name'            => $r['sku_name'],
                        'barcode'             => $r['barcode'],
                        'internal_code'       => $r['internal_code'],
                        'unit'                => $r['unit'],
                        'category_name'       => $r['category_name'],
                        'available_qty'       => $avail,
                        'min_stock_threshold' => $threshold,
                        'shortage'            => $threshold - $avail,
                    ];
                }
            }
            usort($lowStock, fn($a, $b) => ($a['available_qty'] <=> $b['available_qty']) ?: ($b['shortage'] <=> $a['shortage']));

            // 2. Đợt hàng cận hạn (HSD <= today + category.near_expiry_days) hoặc đã hết hạn (HSD <= today)
            $expStmt = $this->pdo->query("
                SELECT b.batch_id, b.sku_id, b.expiry_date, b.qty_on_hand,
                       s.sku_name, s.barcode, s.internal_code, s.unit,
                       c.category_name, c.near_expiry_days,
                       DATEDIFF(b.expiry_date, CURRENT_DATE()) AS days_left
                FROM batch b
                JOIN sku s ON s.sku_id = b.sku_id
                JOIN category c ON c.category_id = s.category_id
                WHERE b.qty_on_hand > 0
                  AND b.expiry_date IS NOT NULL
                  AND DATEDIFF(b.expiry_date, CURRENT_DATE()) <= GREATEST(c.near_expiry_days, 7)
                ORDER BY b.expiry_date ASC, b.batch_id ASC
            ");

            $nearExpiry = [];
            foreach ($expStmt->fetchAll() as $r) {
                $daysLeft = (int)$r['days_left'];
                $nearDays = (int)$r['near_expiry_days'];
                // Chỉ giữ nếu đã hết hạn hoặc nằm trong ngưỡng near_expiry_days (mặc định 7 nếu nhóm = 0)
                $effectiveNear = $nearDays > 0 ? $nearDays : 7;
                if ($daysLeft > $effectiveNear) {
                    continue;
                }
                $nearExpiry[] = [
                    'batch_id'         => (int)$r['batch_id'],
                    'sku_id'           => (int)$r['sku_id'],
                    'sku_name'         => $r['sku_name'],
                    'barcode'          => $r['barcode'],
                    'internal_code'    => $r['internal_code'],
                    'unit'             => $r['unit'],
                    'category_name'    => $r['category_name'],
                    'expiry_date'      => $r['expiry_date'],
                    'qty_on_hand'      => (int)$r['qty_on_hand'],
                    'days_left'        => $daysLeft,
                    'near_expiry_days' => $effectiveNear,
                    'severity'         => $daysLeft <= 0 ? 'EXPIRED' : 'NEAR_EXPIRY',
                ];
            }

            return [
                'low_stock'        => $lowStock,
                'near_expiry'      => $nearExpiry,
                'low_stock_count'  => count($lowStock),
                'near_expiry_count'=> count($nearExpiry),
                'total_alerts'     => count($lowStock) + count($nearExpiry),
            ];
        });
    }

    /**
     * Số liệu tổng quan thời gian thực cho Dashboard Chủ cửa hàng.
     * @return array<string, mixed>
     */
    public function getDashboardSummary(): array
    {
        $today = (new DateTimeImmutable('today'))->format('Y-m-d');
        return Cache::remember('dashboard_summary_' . $today, 15, function () use ($today): array {
            $rev = $this->getRevenueReport($today, $today, 'day');
            $alerts = $this->getAlerts();

            $pendingShifts = (int)$this->pdo->query("SELECT COUNT(*) FROM shift WHERE status = 'PENDING_APPROVAL'")->fetchColumn();
            $pendingAdjust = (int)$this->pdo->query("SELECT COUNT(*) FROM stock_adjustment WHERE status = 'PENDING'")->fetchColumn();
            $pendingLabels = (int)$this->pdo->query("SELECT COUNT(*) FROM price_change WHERE label_status IN ('PENDING','EXPORTED')")->fetchColumn();
            $pendingQrOrders = (int)$this->pdo->query("SELECT COUNT(*) FROM sales_order WHERE status = 'PENDING_REVIEW'")->fetchColumn();
            $unmatchedWebhooks = (int)$this->pdo->query("SELECT COUNT(*) FROM webhook_event WHERE match_status IN ('LATE','UNMATCHED') AND resolved_at IS NULL")->fetchColumn();
            $totalActiveSkus = (int)$this->pdo->query("SELECT COUNT(*) FROM sku WHERE status = 'ACTIVE'")->fetchColumn();

            return [
                'today_revenue'           => $rev['summary']['grand_total'],
                'today_cash_revenue'      => $rev['summary']['cash_total'],
                'today_qr_revenue'        => $rev['summary']['qr_total'],
                'today_orders_count'      => $rev['summary']['order_count'],
                'pending_shifts_count'    => $pendingShifts,
                'pending_adjustments_count' => $pendingAdjust,
                'pending_labels_count'    => $pendingLabels,
                'qr_exceptions_count'     => $pendingQrOrders + $unmatchedWebhooks,
                'low_stock_count'         => $alerts['low_stock_count'],
                'near_expiry_count'       => $alerts['near_expiry_count'],
                'total_alerts_count'      => $alerts['total_alerts'],
                'active_skus_count'       => $totalActiveSkus,
            ];
        });
    }

    /**
     * Báo cáo doanh thu theo ngày hoặc theo ca (US-19, FR-19, NFR-03).
     * @return array<string, mixed>
     */
    public function getRevenueReport(string $from, string $to, string $group = 'day'): array
    {
        [$fromDate, $toDate] = $this->normalizeDateRange($from, $to);
        $group = in_array($group, ['day', 'shift'], true) ? $group : 'day';
        $cacheKey = 'report_rev_' . $fromDate . '_' . $toDate . '_' . $group;

        return Cache::remember($cacheKey, 30, function () use ($fromDate, $toDate, $group): array {
            $fromTs = $fromDate . ' 00:00:00.000';
            $toTs   = $toDate . ' 23:59:59.999';

            if ($group === 'shift') {
                $stmt = $this->pdo->prepare("
                    SELECT s.shift_id, u.full_name AS cashier_name, s.opened_at, s.closed_at, s.status,
                           COUNT(DISTINCT o.order_id) AS order_count,
                           COALESCE(SUM(CASE WHEN p.method = 'CASH' THEN p.amount ELSE 0 END), 0) AS cash_total,
                           COALESCE(SUM(CASE WHEN p.method = 'QR' THEN p.amount ELSE 0 END), 0) AS qr_total,
                           COALESCE(SUM(p.amount), 0) AS grand_total
                    FROM sales_order o
                    JOIN payment p ON p.order_id = o.order_id AND p.status = 'SUCCESS'
                    JOIN shift s ON s.shift_id = o.shift_id
                    JOIN user_account u ON u.user_id = s.cashier_id
                    WHERE o.status = 'PAID' AND o.paid_at BETWEEN ? AND ?
                    GROUP BY s.shift_id, u.full_name, s.opened_at, s.closed_at, s.status
                    ORDER BY s.shift_id DESC
                ");
                $stmt->execute([$fromTs, $toTs]);
                $rows = array_map(fn($r) => [
                    'period'       => 'Ca #' . $r['shift_id'] . ' (' . $r['cashier_name'] . ')',
                    'shift_id'     => (int)$r['shift_id'],
                    'cashier_name' => $r['cashier_name'],
                    'opened_at'    => Response::isoDateTime($r['opened_at']),
                    'closed_at'    => Response::isoDateTime($r['closed_at']),
                    'order_count'  => (int)$r['order_count'],
                    'cash_total'   => (int)$r['cash_total'],
                    'qr_total'     => (int)$r['qr_total'],
                    'grand_total'  => (int)$r['grand_total'],
                ], $stmt->fetchAll());
            } else {
                $stmt = $this->pdo->prepare("
                    SELECT DATE(o.paid_at) AS sale_date,
                           COUNT(DISTINCT o.order_id) AS order_count,
                           COALESCE(SUM(CASE WHEN p.method = 'CASH' THEN p.amount ELSE 0 END), 0) AS cash_total,
                           COALESCE(SUM(CASE WHEN p.method = 'QR' THEN p.amount ELSE 0 END), 0) AS qr_total,
                           COALESCE(SUM(p.amount), 0) AS grand_total
                    FROM sales_order o
                    JOIN payment p ON p.order_id = o.order_id AND p.status = 'SUCCESS'
                    WHERE o.status = 'PAID' AND o.paid_at BETWEEN ? AND ?
                    GROUP BY DATE(o.paid_at)
                    ORDER BY sale_date DESC
                ");
                $stmt->execute([$fromTs, $toTs]);
                $rows = array_map(fn($r) => [
                    'period'      => $r['sale_date'],
                    'order_count' => (int)$r['order_count'],
                    'cash_total'  => (int)$r['cash_total'],
                    'qr_total'    => (int)$r['qr_total'],
                    'grand_total' => (int)$r['grand_total'],
                ], $stmt->fetchAll());
            }

            $cashTotal  = array_sum(array_column($rows, 'cash_total'));
            $qrTotal    = array_sum(array_column($rows, 'qr_total'));
            $grandTotal = array_sum(array_column($rows, 'grand_total'));
            $orderCount = array_sum(array_column($rows, 'order_count'));

            return [
                'from'    => $fromDate,
                'to'      => $toDate,
                'group'   => $group,
                'summary' => [
                    'order_count' => $orderCount,
                    'cash_total'  => $cashTotal,
                    'qr_total'    => $qrTotal,
                    'grand_total' => $grandTotal,
                ],
                'items'   => $rows,
            ];
        });
    }

    /**
     * Báo cáo đối soát thanh toán QR (US-19, FR-19).
     * @return array<string, mixed>
     */
    public function getQrReconciliationReport(string $from, string $to): array
    {
        [$fromDate, $toDate] = $this->normalizeDateRange($from, $to);
        return Cache::remember('report_qr_' . $fromDate . '_' . $toDate, 30, function () use ($fromDate, $toDate): array {
            $fromTs = $fromDate . ' 00:00:00.000';
            $toTs   = $toDate . ' 23:59:59.999';

            $payStmt = $this->pdo->prepare("
                SELECT p.payment_id, p.order_id, o.ref_code, p.amount, p.status AS payment_status,
                       o.status AS order_status, qp.bank_txn_id, qp.confirm_method, p.created_at, p.paid_at
                FROM payment p
                JOIN qr_payment qp ON qp.payment_id = p.payment_id
                JOIN sales_order o ON o.order_id = p.order_id
                WHERE p.method = 'QR' AND p.created_at BETWEEN ? AND ?
                ORDER BY p.payment_id DESC
            ");
            $payStmt->execute([$fromTs, $toTs]);
            $qrPayments = $payStmt->fetchAll();

            $matchedAutoCount = 0;
            $matchedAutoAmount = 0;
            $manualCount = 0;
            $manualAmount = 0;
            $pendingReviewCount = 0;
            $pendingReviewAmount = 0;
            $items = [];

            foreach ($qrPayments as $r) {
                $amt = (int)$r['amount'];
                if ($r['payment_status'] === 'SUCCESS' && $r['confirm_method'] === 'WEBHOOK') {
                    $matchedAutoCount++;
                    $matchedAutoAmount += $amt;
                } elseif ($r['payment_status'] === 'SUCCESS' && $r['confirm_method'] === 'MANUAL') {
                    $manualCount++;
                    $manualAmount += $amt;
                } elseif ($r['order_status'] === 'PENDING_REVIEW') {
                    $pendingReviewCount++;
                    $pendingReviewAmount += $amt;
                }
                $items[] = [
                    'payment_id'     => (int)$r['payment_id'],
                    'order_id'       => (int)$r['order_id'],
                    'ref_code'       => $r['ref_code'],
                    'amount'         => $amt,
                    'payment_status' => $r['payment_status'],
                    'order_status'   => $r['order_status'],
                    'confirm_method' => $r['confirm_method'],
                    'bank_txn_id'    => $r['bank_txn_id'],
                    'created_at'     => Response::isoDateTime($r['created_at']),
                    'paid_at'        => Response::isoDateTime($r['paid_at']),
                ];
            }

            $unStmt = $this->pdo->prepare("
                SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total_amt
                FROM webhook_event
                WHERE match_status IN ('LATE', 'UNMATCHED') AND received_at BETWEEN ? AND ?
            ");
            $unStmt->execute([$fromTs, $toTs]);
            $unRow = $unStmt->fetch();

            return [
                'from'    => $fromDate,
                'to'      => $toDate,
                'summary' => [
                    'matched_auto_count'   => $matchedAutoCount,
                    'matched_auto_amount'  => $matchedAutoAmount,
                    'manual_count'         => $manualCount,
                    'manual_amount'        => $manualAmount,
                    'pending_review_count' => $pendingReviewCount,
                    'pending_review_amount'=> $pendingReviewAmount,
                    'unmatched_late_count' => (int)$unRow['cnt'],
                    'unmatched_late_amount'=> (int)$unRow['total_amt'],
                ],
                'items'   => $items,
            ];
        });
    }

    /**
     * Báo cáo tồn kho và hao hụt theo kỳ (US-20, FR-20).
     * Hao hụt = tổng |qty_diff| các phiếu STOCK_ADJUSTMENT đã APPROVED với qty_diff < 0 trong kỳ.
     * @return array<string, mixed>
     */
    public function getInventoryAndLossReport(string $from, string $to): array
    {
        [$fromDate, $toDate] = $this->normalizeDateRange($from, $to);
        return Cache::remember('report_inv_' . $fromDate . '_' . $toDate, 30, function () use ($fromDate, $toDate): array {
            $fromTs = $fromDate . ' 00:00:00.000';
            $toTs   = $toDate . ' 23:59:59.999';

            $stockSummary = $this->pdo->query("
                SELECT
                    COUNT(DISTINCT s.sku_id) AS total_skus,
                    COALESCE(SUM(CASE WHEN b.expiry_date IS NULL OR b.expiry_date > CURRENT_DATE() THEN b.qty_on_hand ELSE 0 END), 0) AS valid_qty,
                    COALESCE(SUM(CASE WHEN b.expiry_date IS NOT NULL AND b.expiry_date <= CURRENT_DATE() THEN b.qty_on_hand ELSE 0 END), 0) AS expired_qty
                FROM sku s
                LEFT JOIN batch b ON b.sku_id = s.sku_id
                WHERE s.status = 'ACTIVE'
            ")->fetch();

            $lossStmt = $this->pdo->prepare("
                SELECT sa.adjustment_id, sa.reason_type, sa.qty_diff, sa.reason_note, sa.decided_at,
                       s.sku_id, s.sku_name, s.internal_code, s.unit,
                       b.expiry_date,
                       u.full_name AS approved_by_name
                FROM stock_adjustment sa
                JOIN batch b ON b.batch_id = sa.batch_id
                JOIN sku s ON s.sku_id = b.sku_id
                LEFT JOIN user_account u ON u.user_id = sa.decided_by
                WHERE sa.status = 'APPROVED'
                  AND sa.qty_diff < 0
                  AND sa.decided_at BETWEEN ? AND ?
                ORDER BY sa.decided_at DESC
            ");
            $lossStmt->execute([$fromTs, $toTs]);

            $byReason = ['STOCKTAKE' => 0, 'EXPIRED' => 0, 'DAMAGED' => 0];
            $totalLossQty = 0;
            $lossItems = [];

            foreach ($lossStmt->fetchAll() as $r) {
                $lossQty = abs((int)$r['qty_diff']);
                $totalLossQty += $lossQty;
                if (isset($byReason[$r['reason_type']])) {
                    $byReason[$r['reason_type']] += $lossQty;
                }
                $lossItems[] = [
                    'adjustment_id'    => (int)$r['adjustment_id'],
                    'sku_id'           => (int)$r['sku_id'],
                    'sku_name'         => $r['sku_name'],
                    'internal_code'    => $r['internal_code'],
                    'unit'             => $r['unit'],
                    'expiry_date'      => $r['expiry_date'],
                    'reason_type'      => $r['reason_type'],
                    'loss_qty'         => $lossQty,
                    'reason_note'      => $r['reason_note'],
                    'approved_by_name' => $r['approved_by_name'],
                    'decided_at'       => Response::isoDateTime($r['decided_at']),
                ];
            }

            return [
                'from'    => $fromDate,
                'to'      => $toDate,
                'summary' => [
                    'total_active_skus' => (int)$stockSummary['total_skus'],
                    'total_valid_qty'   => (int)$stockSummary['valid_qty'],
                    'total_expired_qty' => (int)$stockSummary['expired_qty'],
                    'total_loss_qty'    => $totalLossQty,
                    'loss_stocktake'    => $byReason['STOCKTAKE'],
                    'loss_expired'      => $byReason['EXPIRED'],
                    'loss_damaged'      => $byReason['DAMAGED'],
                ],
                'items'   => $lossItems,
            ];
        });
    }

    /**
     * Xem và lọc nhật ký thao tác (US-21, FR-21, BR-10).
     * @return array{items: array<int, array<string, mixed>>, total: int}
     */
    public function listAuditLogs(?int $userId, string $action, string $from, string $to, int $page = 1, int $size = 30): array
    {
        $page = max(1, $page);
        $size = max(1, min(100, $size));
        $offset = ($page - 1) * $size;

        $where = [];
        $params = [];

        if ($userId !== null && $userId > 0) {
            $where[] = "al.user_id = ?";
            $params[] = $userId;
        }
        if ($action !== '') {
            $where[] = "al.action = ?";
            $params[] = strtoupper($action);
        }
        if ($from !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $from)) {
            $where[] = "al.created_at >= ?";
            $params[] = $from . ' 00:00:00.000';
        }
        if ($to !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) {
            $where[] = "al.created_at <= ?";
            $params[] = $to . ' 23:59:59.999';
        }

        $whereSql = $where ? 'WHERE ' . implode(' AND ', $where) : '';

        $cStmt = $this->pdo->prepare("SELECT COUNT(*) FROM audit_log al {$whereSql}");
        $cStmt->execute($params);
        $total = (int)$cStmt->fetchColumn();

        $stmt = $this->pdo->prepare("
            SELECT al.*, u.username, u.full_name
            FROM audit_log al
            LEFT JOIN user_account u ON u.user_id = al.user_id
            {$whereSql}
            ORDER BY al.log_id DESC
            LIMIT {$size} OFFSET {$offset}
        ");
        $stmt->execute($params);

        $items = array_map(fn($r) => [
            'log_id'      => (int)$r['log_id'],
            'user_id'     => $r['user_id'] !== null ? (int)$r['user_id'] : null,
            'username'    => $r['username'],
            'full_name'   => $r['full_name'] ?? 'Hệ thống',
            'action'      => $r['action'],
            'entity_type' => $r['entity_type'],
            'entity_id'   => $r['entity_id'] !== null ? (int)$r['entity_id'] : null,
            'old_value'   => $r['old_value'] !== null ? json_decode((string)$r['old_value'], true) : null,
            'new_value'   => $r['new_value'] !== null ? json_decode((string)$r['new_value'], true) : null,
            'reason'      => $r['reason'],
            'created_at'  => Response::isoDateTime($r['created_at']),
        ], $stmt->fetchAll());

        return ['items' => $items, 'total' => $total];
    }

    public static function sanitizeCsvCell($val)
    {
        if ($val === null || is_int($val) || is_float($val)) {
            return $val;
        }
        $str = (string)$val;
        if ($str === '') {
            return '';
        }
        // Chống CSV Formula / DDE Injection khi mở bằng Excel (cho phép số âm thuần như -1000)
        $first = $str[0];
        if (in_array($first, ['=', '+', '@', "\t", "\r"], true) || ($first === '-' && !is_numeric($str))) {
            return "'" . $str;
        }
        return $str;
    }

    /**
     * Xuất CSV có UTF-8 BOM mở chuẩn trên Excel tiếng Việt (US-22, FR-22).
     * @param string[] $headers
     * @param array<int, array<int, scalar|null>> $rows
     */
    public static function formatCsvWithBom(array $headers, array $rows): string
    {
        $fp = fopen('php://temp', 'r+');
        fwrite($fp, "\xEF\xBB\xBF");
        fputcsv($fp, $headers);
        foreach ($rows as $row) {
            fputcsv($fp, array_map([self::class, 'sanitizeCsvCell'], $row));
        }
        rewind($fp);
        $csv = (string)stream_get_contents($fp);
        fclose($fp);
        return $csv;
    }

    /**
     * @param string[] $headers
     * @param array<int, array<int, scalar|null>> $rows
     */
    public static function sendCsvDownload(string $filename, array $headers, array $rows): void
    {
        $safeName = preg_replace('/[^a-zA-Z0-9._-]/', '_', $filename) ?: 'report.csv';
        $csv = self::formatCsvWithBom($headers, $rows);
        Response::emitSecurityHeaders();
        header('Cache-Control: no-store');
        http_response_code(200);
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="' . $safeName . '"');
        echo $csv;
        exit;
    }

    /**
     * @return array{0: string, 1: string}
     */
    private function normalizeDateRange(string $from, string $to): array
    {
        $today = (new DateTimeImmutable('today'))->format('Y-m-d');
        $defaultFrom = (new DateTimeImmutable('today'))->modify('-6 days')->format('Y-m-d');
        $fromDate = $from !== '' ? $from : $defaultFrom;
        $toDate   = $to !== '' ? $to : $today;

        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $fromDate) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $toDate)) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Định dạng ngày phải là YYYY-MM-DD');
        }
        if ($fromDate > $toDate) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Ngày bắt đầu không được lớn hơn ngày kết thúc');
        }
        return [$fromDate, $toDate];
    }
}
