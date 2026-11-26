<?php
declare(strict_types=1);

namespace App\Audit;

use PDO;

/**
 * Dịch vụ nhật ký thao tác (chỉ ghi thêm - append-only, BR-10).
 * Không bao giờ có thao tác UPDATE hay DELETE trên audit_log.
 */
final class AuditService
{
    private PDO $pdo;

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
    }

    /**
     * @param array<string, mixed>|null $oldValue
     * @param array<string, mixed>|null $newValue
     */
    public function log(
        ?int $userId,
        string $action,
        string $entityType,
        ?int $entityId = null,
        ?array $oldValue = null,
        ?array $newValue = null,
        ?string $reason = null
    ): void {
        $stmt = $this->pdo->prepare("
            INSERT INTO audit_log (user_id, action, entity_type, entity_id, old_value, new_value, reason)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            $userId,
            $action,
            $entityType,
            $entityId,
            $oldValue !== null ? json_encode($oldValue, JSON_UNESCAPED_UNICODE) : null,
            $newValue !== null ? json_encode($newValue, JSON_UNESCAPED_UNICODE) : null,
            $reason,
        ]);
    }
}
