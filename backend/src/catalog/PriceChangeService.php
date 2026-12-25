<?php
declare(strict_types=1);

namespace App\Catalog;

use App\Audit\AuditService;
use App\Common\ApiException;
use App\Common\Cache;
use App\Common\Response;
use PDO;

/**
 * Dịch vụ đổi giá, lập danh sách tem cần in lại và xác nhận đã thay tem (US-04, US-05, BR-06, BR-13).
 */
final class PriceChangeService
{
    private PDO $pdo;
    private AuditService $audit;

    public function __construct(PDO $pdo, AuditService $audit)
    {
        $this->pdo   = $pdo;
        $this->audit = $audit;
    }

    /**
     * Đổi giá SKU và tự động tạo mục tem cần in lại (US-04, G5).
     * Đơn đã tạo giữ nguyên unit_price đã chốt (BR-06).
     * @return array<string, mixed>
     */
    public function changePrice(int $ownerId, int $skuId, int $newPrice, string $reason = ''): array
    {
        if ($newPrice < 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Giá bán mới phải lớn hơn hoặc bằng 0');
        }

        $this->pdo->beginTransaction();
        try {
            $stmt = $this->pdo->prepare("SELECT sku_id, sku_name, barcode, internal_code, unit, price FROM sku WHERE sku_id = ? FOR UPDATE");
            $stmt->execute([$skuId]);
            $sku = $stmt->fetch();
            if (!$sku) {
                throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy sản phẩm');
            }

            $oldPrice = (int)$sku['price'];
            if ($newPrice === $oldPrice) {
                throw new ApiException(400, 'VALIDATION_ERROR', 'Giá mới phải khác giá hiện tại');
            }

            $this->pdo->prepare("UPDATE sku SET price = ? WHERE sku_id = ?")
                ->execute([$newPrice, $skuId]);

            $this->pdo->prepare("
                INSERT INTO price_change (sku_id, old_price, new_price, changed_by, label_status)
                VALUES (?, ?, ?, ?, 'PENDING')
            ")->execute([$skuId, $oldPrice, $newPrice, $ownerId]);
            $pcId = (int)$this->pdo->lastInsertId();

            $this->audit->log(
                $ownerId,
                'PRICE_CHANGE',
                'SKU',
                $skuId,
                ['price' => $oldPrice],
                ['price' => $newPrice, 'price_change_id' => $pcId],
                $reason !== '' ? $reason : 'Đổi giá bán lẻ'
            );

            $this->pdo->commit();
            Cache::invalidateReportCaches();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return $this->getById($pcId);
    }

    /**
     * Danh sách tem cần in lại / chưa thay (US-04, US-05).
     * status = '' (mặc định trả tất cả), 'UNCONFIRMED' (PENDING + EXPORTED), 'PENDING', 'EXPORTED', 'CONFIRMED'.
     * @return array{items: array<int, array<string, mixed>>, total: int, pending_count: int, unconfirmed_count: int}
     */
    public function listLabelReprints(string $status = ''): array
    {
        $where = '';
        $params = [];
        $st = strtoupper(trim($status));
        if ($st === 'UNCONFIRMED') {
            $where = "WHERE pc.label_status IN ('PENDING', 'EXPORTED')";
        } elseif (in_array($st, ['PENDING', 'EXPORTED', 'CONFIRMED'], true)) {
            $where = "WHERE pc.label_status = ?";
            $params[] = $st;
        }

        $stmt = $this->pdo->prepare("
            SELECT pc.*, s.sku_name, s.barcode, s.internal_code, s.unit,
                   uc.full_name AS changed_by_name,
                   uf.full_name AS confirmed_by_name
            FROM price_change pc
            JOIN sku s ON s.sku_id = pc.sku_id
            JOIN user_account uc ON uc.user_id = pc.changed_by
            LEFT JOIN user_account uf ON uf.user_id = pc.confirmed_by
            {$where}
            ORDER BY (pc.label_status = 'CONFIRMED') ASC, pc.price_change_id DESC
            LIMIT 200
        ");
        $stmt->execute($params);
        $items = array_map([$this, 'formatRow'], $stmt->fetchAll());

        $counts = $this->pdo->query("
            SELECT
                SUM(CASE WHEN label_status = 'PENDING' THEN 1 ELSE 0 END) AS pending_cnt,
                SUM(CASE WHEN label_status IN ('PENDING','EXPORTED') THEN 1 ELSE 0 END) AS unconfirmed_cnt
            FROM price_change
        ")->fetch();

        return [
            'items'             => $items,
            'total'             => count($items),
            'pending_count'     => (int)($counts['pending_cnt'] ?? 0),
            'unconfirmed_count' => (int)($counts['unconfirmed_cnt'] ?? 0),
        ];
    }

    /**
     * Xuất danh sách tem để in (đánh dấu PENDING -> EXPORTED, US-04).
     * @param int[]|null $ids
     * @return array{exported_count: int, items: array<int, array<string, mixed>>}
     */
    public function exportLabels(int $ownerId, ?array $ids = null): array
    {
        $this->pdo->beginTransaction();
        try {
            if ($ids !== null && count($ids) > 0) {
                $cleanIds = array_values(array_unique(array_map('intval', $ids)));
                $ph = implode(',', array_fill(0, count($cleanIds), '?'));
                $this->pdo->prepare("
                    UPDATE price_change
                    SET label_status = 'EXPORTED', exported_at = CURRENT_TIMESTAMP(3)
                    WHERE price_change_id IN ({$ph}) AND label_status = 'PENDING'
                ")->execute($cleanIds);

                $stmt = $this->pdo->prepare("
                    SELECT pc.*, s.sku_name, s.barcode, s.internal_code, s.unit,
                           uc.full_name AS changed_by_name, uf.full_name AS confirmed_by_name
                    FROM price_change pc
                    JOIN sku s ON s.sku_id = pc.sku_id
                    JOIN user_account uc ON uc.user_id = pc.changed_by
                    LEFT JOIN user_account uf ON uf.user_id = pc.confirmed_by
                    WHERE pc.price_change_id IN ({$ph})
                    ORDER BY pc.price_change_id DESC
                ");
                $stmt->execute($cleanIds);
                $rows = $stmt->fetchAll();
            } else {
                $pendingIds = $this->pdo->query("SELECT price_change_id FROM price_change WHERE label_status IN ('PENDING', 'EXPORTED') ORDER BY price_change_id DESC")
                    ->fetchAll(PDO::FETCH_COLUMN);
                $this->pdo->exec("
                    UPDATE price_change
                    SET label_status = 'EXPORTED', exported_at = CURRENT_TIMESTAMP(3)
                    WHERE label_status = 'PENDING'
                ");
                if (empty($pendingIds)) {
                    $rows = [];
                } else {
                    $ph = implode(',', array_fill(0, count($pendingIds), '?'));
                    $stmt = $this->pdo->prepare("
                        SELECT pc.*, s.sku_name, s.barcode, s.internal_code, s.unit,
                               uc.full_name AS changed_by_name, uf.full_name AS confirmed_by_name
                        FROM price_change pc
                        JOIN sku s ON s.sku_id = pc.sku_id
                        JOIN user_account uc ON uc.user_id = pc.changed_by
                        LEFT JOIN user_account uf ON uf.user_id = pc.confirmed_by
                        WHERE pc.price_change_id IN ({$ph})
                        ORDER BY pc.price_change_id DESC
                    ");
                    $stmt->execute($pendingIds);
                    $rows = $stmt->fetchAll();
                }
            }
            $this->pdo->commit();
            Cache::invalidateReportCaches();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        $items = array_map([$this, 'formatRow'], $rows);
        return [
            'exported_count' => count($items),
            'items'          => $items,
        ];
    }

    /**
     * Nhân viên kho xác nhận đã thay tem trên kệ (US-05, FR-05, BR-13).
     * @return array<string, mixed>
     */
    public function confirmLabelReplaced(int $warehouseUserId, int $priceChangeId): array
    {
        $existing = $this->getById($priceChangeId);
        if ($existing['label_status'] === 'CONFIRMED') {
            return $existing;
        }

        $this->pdo->prepare("
            UPDATE price_change
            SET label_status = 'CONFIRMED', confirmed_by = ?, confirmed_at = CURRENT_TIMESTAMP(3)
            WHERE price_change_id = ?
        ")->execute([$warehouseUserId, $priceChangeId]);

        $this->audit->log(
            $warehouseUserId,
            'LABEL_CONFIRM',
            'PRICE_CHANGE',
            $priceChangeId,
            ['label_status' => $existing['label_status']],
            ['label_status' => 'CONFIRMED', 'sku_id' => $existing['sku_id']],
            'Nhân viên kho xác nhận đã thay tem giá trên kệ'
        );
        Cache::invalidateReportCaches();

        return $this->getById($priceChangeId);
    }

    /**
     * @return array<string, mixed>
     */
    public function getById(int $priceChangeId): array
    {
        $stmt = $this->pdo->prepare("
            SELECT pc.*, s.sku_name, s.barcode, s.internal_code, s.unit,
                   uc.full_name AS changed_by_name,
                   uf.full_name AS confirmed_by_name
            FROM price_change pc
            JOIN sku s ON s.sku_id = pc.sku_id
            JOIN user_account uc ON uc.user_id = pc.changed_by
            LEFT JOIN user_account uf ON uf.user_id = pc.confirmed_by
            WHERE pc.price_change_id = ?
        ");
        $stmt->execute([$priceChangeId]);
        $row = $stmt->fetch();
        if (!$row) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy bản ghi đổi giá');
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
            'price_change_id'   => (int)$r['price_change_id'],
            'sku_id'            => (int)$r['sku_id'],
            'sku_name'          => $r['sku_name'],
            'barcode'           => $r['barcode'],
            'internal_code'     => $r['internal_code'],
            'unit'              => $r['unit'],
            'old_price'         => (int)$r['old_price'],
            'new_price'         => (int)$r['new_price'],
            'changed_by'        => (int)$r['changed_by'],
            'changed_by_name'   => $r['changed_by_name'],
            'changed_at'        => Response::isoDateTime($r['changed_at']),
            'label_status'      => $r['label_status'],
            'exported_at'       => Response::isoDateTime($r['exported_at']),
            'confirmed_by'      => $r['confirmed_by'] !== null ? (int)$r['confirmed_by'] : null,
            'confirmed_by_name' => $r['confirmed_by_name'],
            'confirmed_at'      => Response::isoDateTime($r['confirmed_at']),
        ];
    }
}
