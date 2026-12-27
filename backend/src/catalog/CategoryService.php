<?php
declare(strict_types=1);

namespace App\Catalog;

use App\Common\ApiException;
use PDO;

final class CategoryService
{
    private PDO $pdo;

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, total: int}
     */
    public function listAll(): array
    {
        $rows = $this->pdo->query("
            SELECT category_id, category_name, min_stock_default, near_expiry_days
            FROM category
            ORDER BY category_id ASC
        ")->fetchAll();

        $items = array_map(fn($r) => [
            'category_id'       => (int)$r['category_id'],
            'category_name'     => $r['category_name'],
            'min_stock_default' => (int)$r['min_stock_default'],
            'near_expiry_days'  => (int)$r['near_expiry_days'],
        ], $rows);

        return ['items' => $items, 'total' => count($items)];
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function create(array $data): array
    {
        $name = trim((string)($data['category_name'] ?? ''));
        $minStock = isset($data['min_stock_default']) ? (int)$data['min_stock_default'] : 0;
        $nearDays = isset($data['near_expiry_days']) ? (int)$data['near_expiry_days'] : 7;

        if ($name === '') {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Tên nhóm hàng không được để trống');
        }
        if ($minStock < 0 || $nearDays < 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Ngưỡng cảnh báo phải lớn hơn hoặc bằng 0');
        }

        $chk = $this->pdo->prepare("SELECT category_id FROM category WHERE LOWER(category_name) = LOWER(?)");
        $chk->execute([$name]);
        if ($chk->fetchColumn()) {
            throw new ApiException(409, 'DUPLICATE_CATEGORY', 'Tên nhóm hàng đã tồn tại');
        }

        $ins = $this->pdo->prepare("
            INSERT INTO category (category_name, min_stock_default, near_expiry_days)
            VALUES (?, ?, ?)
        ");
        $ins->execute([$name, $minStock, $nearDays]);
        $id = (int)$this->pdo->lastInsertId();

        return [
            'category_id'       => $id,
            'category_name'     => $name,
            'min_stock_default' => $minStock,
            'near_expiry_days'  => $nearDays,
        ];
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function update(int $id, array $data): array
    {
        $stmt = $this->pdo->prepare("SELECT * FROM category WHERE category_id = ?");
        $stmt->execute([$id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy nhóm hàng');
        }

        $name     = isset($data['category_name']) ? trim((string)$data['category_name']) : $existing['category_name'];
        $minStock = isset($data['min_stock_default']) ? (int)$data['min_stock_default'] : (int)$existing['min_stock_default'];
        $nearDays = isset($data['near_expiry_days']) ? (int)$data['near_expiry_days'] : (int)$existing['near_expiry_days'];

        if ($name === '' || $minStock < 0 || $nearDays < 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Thông tin nhóm hàng không hợp lệ');
        }
        $dup = $this->pdo->prepare("
            SELECT category_id FROM category
            WHERE LOWER(category_name) = LOWER(?) AND category_id <> ?
        ");
        $dup->execute([$name, $id]);
        if ($dup->fetchColumn()) {
            throw new ApiException(409, 'DUPLICATE_CATEGORY', 'Tên nhóm hàng đã tồn tại');
        }
        $upd = $this->pdo->prepare("
            UPDATE category SET category_name = ?, min_stock_default = ?, near_expiry_days = ?
            WHERE category_id = ?
        ");
        $upd->execute([$name, $minStock, $nearDays, $id]);

        return [
            'category_id'       => $id,
            'category_name'     => $name,
            'min_stock_default' => $minStock,
            'near_expiry_days'  => $nearDays,
        ];
    }
}
