<?php
declare(strict_types=1);

namespace App\Catalog;

use App\Common\ApiException;
use App\Common\Response;
use PDO;

final class SkuService
{
    private PDO $pdo;

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, total: int}
     */
    public function listSkus(string $q = '', ?int $categoryId = null, string $status = '', int $page = 1, int $size = 20): array
    {
        $page = max(1, $page);
        $size = max(1, min(100, $size));
        $offset = ($page - 1) * $size;

        $where = [];
        $params = [];

        if ($q !== '') {
            $where[] = "(s.sku_name LIKE ? OR s.barcode LIKE ? OR s.internal_code LIKE ?)";
            $like = "%{$q}%";
            $params[] = $like;
            $params[] = $like;
            $params[] = $like;
        }
        if ($categoryId !== null && $categoryId > 0) {
            $where[] = "s.category_id = ?";
            $params[] = $categoryId;
        }
        if ($status !== '' && in_array(strtoupper($status), ['ACTIVE', 'DISCONTINUED'], true)) {
            $where[] = "s.status = ?";
            $params[] = strtoupper($status);
        }

        $whereSql = count($where) > 0 ? 'WHERE ' . implode(' AND ', $where) : '';

        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM sku s {$whereSql}");
        $countStmt->execute($params);
        $total = (int)$countStmt->fetchColumn();

        $sql = "
            SELECT s.*, c.category_name, c.min_stock_default,
                   COALESCE((
                       SELECT SUM(b.qty_on_hand)
                       FROM batch b
                       WHERE b.sku_id = s.sku_id
                         AND (b.expiry_date IS NULL OR b.expiry_date > CURRENT_DATE())
                   ), 0) AS available_qty
            FROM sku s
            JOIN category c ON c.category_id = s.category_id
            {$whereSql}
            ORDER BY s.sku_id DESC
            LIMIT {$size} OFFSET {$offset}
        ";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $items = array_map([$this, 'formatSku'], $rows);
        return ['items' => $items, 'total' => $total];
    }

    /**
     * Tra SKU theo mã vạch hoặc mã nội bộ (AC2.1, AC7.1, AC7.2, AC14.5).
     * @return array<string, mixed>
     */
    public function findByCode(string $code): array
    {
        $code = trim($code);
        if ($code === '') {
            throw new ApiException(404, 'BARCODE_NOT_FOUND', 'Không tìm thấy mã vạch');
        }

        $stmt = $this->pdo->prepare("
            SELECT s.*, c.category_name, c.min_stock_default,
                   COALESCE((
                       SELECT SUM(b.qty_on_hand)
                       FROM batch b
                       WHERE b.sku_id = s.sku_id
                         AND (b.expiry_date IS NULL OR b.expiry_date > CURRENT_DATE())
                   ), 0) AS available_qty
            FROM sku s
            JOIN category c ON c.category_id = s.category_id
            WHERE s.barcode = ? OR s.internal_code = ?
            LIMIT 1
        ");
        $stmt->execute([$code, $code]);
        $row = $stmt->fetch();
        if (!$row) {
            throw new ApiException(404, 'BARCODE_NOT_FOUND', 'Không tìm thấy mã vạch');
        }
        return $this->formatSku($row);
    }

    /**
     * Tạo SKU mới (AC2.1, AC2.2, AC2.3).
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function create(array $data): array
    {
        $name       = trim((string)($data['sku_name'] ?? ''));
        $unit       = trim((string)($data['unit'] ?? ''));
        $categoryId = (int)($data['category_id'] ?? 0);
        $barcode    = isset($data['barcode']) ? trim((string)$data['barcode']) : '';
        $barcode    = $barcode === '' ? null : $barcode;
        $hasExpiry  = !empty($data['has_expiry']) ? 1 : 0;
        $minStock   = isset($data['min_stock']) && $data['min_stock'] !== '' && $data['min_stock'] !== null
            ? (int)$data['min_stock']
            : null;

        if (!isset($data['price']) || !is_numeric($data['price']) || (int)$data['price'] < 0 || (string)(int)$data['price'] !== (string)$data['price']) {
            // Chấp nhận số nguyên từ JSON
            if (!isset($data['price']) || !is_int($data['price']) && !(is_string($data['price']) && ctype_digit($data['price']))) {
                throw new ApiException(400, 'VALIDATION_ERROR', 'Giá bán phải là số nguyên không âm');
            }
        }
        $price = (int)$data['price'];

        if ($name === '' || $unit === '' || $categoryId <= 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập đầy đủ tên hàng, đơn vị tính và nhóm hàng');
        }
        if ($minStock !== null && $minStock < 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Ngưỡng tồn tối thiểu phải lớn hơn hoặc bằng 0');
        }

        // Kiểm tra nhóm hàng tồn tại
        $catChk = $this->pdo->prepare("SELECT category_id FROM category WHERE category_id = ?");
        $catChk->execute([$categoryId]);
        if (!$catChk->fetchColumn()) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Nhóm hàng không tồn tại');
        }

        // Kiểm tra mã vạch trùng (AC2.2)
        if ($barcode !== null) {
            $dup = $this->pdo->prepare("SELECT sku_id FROM sku WHERE barcode = ?");
            $dup->execute([$barcode]);
            if ($dup->fetchColumn()) {
                throw new ApiException(409, 'DUPLICATE_BARCODE', 'Mã vạch đã có trong danh mục');
            }
        }

        $this->pdo->beginTransaction();
        try {
            $tempCode = 'TMP' . bin2hex(random_bytes(8));
            $ins = $this->pdo->prepare("
                INSERT INTO sku (category_id, barcode, internal_code, sku_name, unit, price, has_expiry, min_stock, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
            ");
            $ins->execute([$categoryId, $barcode, $tempCode, $name, $unit, $price, $hasExpiry, $minStock]);
            $skuId = (int)$this->pdo->lastInsertId();

            $internalCode = self::formatInternalCode($skuId);
            $this->pdo->prepare("UPDATE sku SET internal_code = ? WHERE sku_id = ?")
                ->execute([$internalCode, $skuId]);

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }

        return $this->getById($skuId);
    }

    /**
     * Sửa SKU hoặc ngừng bán (AC2.4). Hỗ trợ cập nhật giá bán.
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function update(int $skuId, array $data): array
    {
        $existing = $this->getById($skuId);

        $price = $existing['price'];
        if (array_key_exists('price', $data)) {
            if (!is_numeric($data['price']) || (int)$data['price'] < 0 || (string)(int)$data['price'] !== (string)$data['price']) {
                throw new ApiException(400, 'VALIDATION_ERROR', 'Giá bán phải là số nguyên không âm');
            }
            $price = (int)$data['price'];
        }

        $name       = array_key_exists('sku_name', $data) ? trim((string)$data['sku_name']) : $existing['sku_name'];
        $unit       = array_key_exists('unit', $data) ? trim((string)$data['unit']) : $existing['unit'];
        $categoryId = array_key_exists('category_id', $data) ? (int)$data['category_id'] : $existing['category_id'];
        $hasExpiry  = array_key_exists('has_expiry', $data) ? (!empty($data['has_expiry']) ? 1 : 0) : ($existing['has_expiry'] ? 1 : 0);
        $status     = array_key_exists('status', $data) ? strtoupper(trim((string)$data['status'])) : $existing['status'];

        $barcode = $existing['barcode'];
        if (array_key_exists('barcode', $data)) {
            $b = trim((string)($data['barcode'] ?? ''));
            $barcode = $b === '' ? null : $b;
        }

        $minStock = $existing['min_stock'];
        if (array_key_exists('min_stock', $data)) {
            $minStock = ($data['min_stock'] === '' || $data['min_stock'] === null) ? null : (int)$data['min_stock'];
        }

        if ($name === '' || $unit === '' || $categoryId <= 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Tên hàng, đơn vị và nhóm hàng không được để trống');
        }
        if (!in_array($status, ['ACTIVE', 'DISCONTINUED'], true)) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Trạng thái SKU không hợp lệ');
        }
        if ($minStock !== null && $minStock < 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Ngưỡng tồn tối thiểu phải lớn hơn hoặc bằng 0');
        }

        if ($barcode !== null && $barcode !== $existing['barcode']) {
            $dup = $this->pdo->prepare("SELECT sku_id FROM sku WHERE barcode = ? AND sku_id <> ?");
            $dup->execute([$barcode, $skuId]);
            if ($dup->fetchColumn()) {
                throw new ApiException(409, 'DUPLICATE_BARCODE', 'Mã vạch đã có trong danh mục');
            }
        }

        $upd = $this->pdo->prepare("
            UPDATE sku
            SET category_id = ?, barcode = ?, sku_name = ?, unit = ?, price = ?, has_expiry = ?, min_stock = ?, status = ?
            WHERE sku_id = ?
        ");
        $upd->execute([$categoryId, $barcode, $name, $unit, $price, $hasExpiry, $minStock, $status, $skuId]);

        return $this->getById($skuId);
    }

    /**
     * @return array<string, mixed>
     */
    public function getById(int $skuId): array
    {
        $stmt = $this->pdo->prepare("
            SELECT s.*, c.category_name, c.min_stock_default,
                   COALESCE((
                       SELECT SUM(b.qty_on_hand)
                       FROM batch b
                       WHERE b.sku_id = s.sku_id
                         AND (b.expiry_date IS NULL OR b.expiry_date > CURRENT_DATE())
                   ), 0) AS available_qty
            FROM sku s
            JOIN category c ON c.category_id = s.category_id
            WHERE s.sku_id = ?
        ");
        $stmt->execute([$skuId]);
        $row = $stmt->fetch();
        if (!$row) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy sản phẩm');
        }
        return $this->formatSku($row);
    }

    public static function formatInternalCode(int $skuId): string
    {
        return 'NB' . str_pad((string)$skuId, 8, '0', STR_PAD_LEFT);
    }

    /**
     * @param array<string, mixed> $r
     * @return array<string, mixed>
     */
    private function formatSku(array $r): array
    {
        return [
            'sku_id'        => (int)$r['sku_id'],
            'category_id'   => (int)$r['category_id'],
            'category_name' => $r['category_name'],
            'barcode'       => $r['barcode'],
            'internal_code' => $r['internal_code'],
            'sku_name'      => $r['sku_name'],
            'unit'          => $r['unit'],
            'price'         => (int)$r['price'],
            'has_expiry'    => (bool)$r['has_expiry'],
            'min_stock'     => $r['min_stock'] !== null ? (int)$r['min_stock'] : null,
            'effective_min_stock' => $r['min_stock'] !== null ? (int)$r['min_stock'] : (int)$r['min_stock_default'],
            'status'        => $r['status'],
            'available_qty' => (int)$r['available_qty'],
            'created_at'    => Response::isoDateTime($r['created_at']),
        ];
    }
}
