<?php
declare(strict_types=1);

namespace App\User;

use App\Audit\AuditService;
use App\Common\ApiException;
use App\Common\Response;
use PDO;

final class UserService
{
    private PDO $pdo;
    private AuditService $audit;

    public function __construct(PDO $pdo, AuditService $audit)
    {
        $this->pdo   = $pdo;
        $this->audit = $audit;
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, total: int}
     */
    public function listUsers(): array
    {
        $users = $this->pdo->query("
            SELECT user_id, username, full_name, status, created_at
            FROM user_account
            ORDER BY user_id ASC
        ")->fetchAll();

        $roleRows = $this->pdo->query("
            SELECT ur.user_id, r.role_code
            FROM user_role ur
            JOIN role r ON r.role_id = ur.role_id
            ORDER BY r.role_id ASC
        ")->fetchAll();

        $rolesByUser = [];
        foreach ($roleRows as $row) {
            $rolesByUser[(int)$row['user_id']][] = $row['role_code'];
        }

        $items = [];
        foreach ($users as $u) {
            $uid = (int)$u['user_id'];
            $items[] = [
                'user_id'    => $uid,
                'username'   => $u['username'],
                'full_name'  => $u['full_name'],
                'status'     => $u['status'],
                'roles'      => $rolesByUser[$uid] ?? [],
                'created_at' => Response::isoDateTime($u['created_at']),
            ];
        }

        return ['items' => $items, 'total' => count($items)];
    }

    /**
     * Tạo tài khoản mới (AC6.1, AC6.2). Nếu không gửi password thì sinh mật khẩu ngẫu nhiên.
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function createUser(int $actorId, array $data): array
    {
        $username = trim((string)($data['username'] ?? ''));
        $fullName = trim((string)($data['full_name'] ?? ''));
        $roles    = $data['roles'] ?? [];
        $password = isset($data['password']) && trim((string)$data['password']) !== ''
            ? (string)$data['password']
            : self::generateTemporaryPassword();

        if ($username === '' || $fullName === '') {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Tên đăng nhập và họ tên không được để trống');
        }
        if (!preg_match('/^[a-zA-Z0-9._-]{3,50}$/', $username)) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Tên đăng nhập chỉ gồm chữ, số, dấu chấm, gạch ngang/dưới (3–50 ký tự)');
        }
        if (strlen($password) < 6) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Mật khẩu tối thiểu 6 ký tự');
        }
        if (!is_array($roles) || count($roles) === 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Phải chọn ít nhất một vai trò');
        }

        $roleMap = $this->getRoleMap();
        $cleanRoles = array_values(array_unique(array_map('strtoupper', array_map('strval', $roles))));
        foreach ($cleanRoles as $rc) {
            if (!isset($roleMap[$rc])) {
                throw new ApiException(400, 'VALIDATION_ERROR', "Vai trò không hợp lệ: {$rc}");
            }
        }

        // Kiểm tra trùng username không phân biệt hoa thường (AC6.2)
        $chk = $this->pdo->prepare("SELECT user_id FROM user_account WHERE LOWER(username) = LOWER(?)");
        $chk->execute([$username]);
        if ($chk->fetchColumn()) {
            throw new ApiException(409, 'DUPLICATE_USERNAME', 'Tên đăng nhập đã tồn tại');
        }

        $hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 10]);

        $this->pdo->beginTransaction();
        try {
            $ins = $this->pdo->prepare("
                INSERT INTO user_account (username, password_hash, full_name, status)
                VALUES (?, ?, ?, 'ACTIVE')
            ");
            $ins->execute([$username, $hash, $fullName]);
            $newUserId = (int)$this->pdo->lastInsertId();

            $insRole = $this->pdo->prepare("INSERT INTO user_role (user_id, role_id) VALUES (?, ?)");
            foreach ($cleanRoles as $rc) {
                $insRole->execute([$newUserId, $roleMap[$rc]]);
            }

            // Không ghi mật khẩu vào nhật ký
            $this->audit->log(
                $actorId,
                'ACCOUNT_CREATE',
                'USER_ACCOUNT',
                $newUserId,
                null,
                ['username' => $username, 'full_name' => $fullName, 'roles' => $cleanRoles],
                'Tạo tài khoản mới'
            );

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }

        $created = $this->getUserById($newUserId);
        $created['temporary_password'] = $password;
        return $created;
    }

    /**
     * Sửa họ tên, khóa hoặc mở khóa tài khoản (AC6.4, AC6.6).
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function updateUser(int $actorId, int $targetId, array $data): array
    {
        $existing = $this->getUserById($targetId);
        $newFullName = isset($data['full_name']) ? trim((string)$data['full_name']) : $existing['full_name'];
        $newStatus   = isset($data['status']) ? strtoupper(trim((string)$data['status'])) : $existing['status'];

        if ($newFullName === '') {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Họ tên không được để trống');
        }
        if (!in_array($newStatus, ['ACTIVE', 'LOCKED'], true)) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Trạng thái không hợp lệ');
        }

        $this->pdo->beginTransaction();
        try {
            if ($newStatus === 'LOCKED' && $existing['status'] === 'ACTIVE' && in_array('OWNER', $existing['roles'], true)) {
                $activeOwners = $this->countActiveOwners();
                if ($activeOwners <= 1) {
                    $this->pdo->rollBack();
                    throw new ApiException(409, 'LAST_OWNER', 'Hệ thống phải còn ít nhất một Chủ cửa hàng đang hoạt động');
                }
            }

            $upd = $this->pdo->prepare("UPDATE user_account SET full_name = ?, status = ? WHERE user_id = ?");
            $upd->execute([$newFullName, $newStatus, $targetId]);

            if ($newStatus !== $existing['status']) {
                $action = $newStatus === 'LOCKED' ? 'ACCOUNT_LOCK' : 'ACCOUNT_UNLOCK';
                $this->audit->log(
                    $actorId,
                    $action,
                    'USER_ACCOUNT',
                    $targetId,
                    ['status' => $existing['status']],
                    ['status' => $newStatus],
                    $newStatus === 'LOCKED' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'
                );
            }

            $this->pdo->commit();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return $this->getUserById($targetId);
    }

    /**
     * Gán tập vai trò cho tài khoản (AC6.3, AC6.6).
     * @param string[] $roles
     * @return array<string, mixed>
     */
    public function setRoles(int $actorId, int $targetId, array $roles): array
    {
        $existing = $this->getUserById($targetId);
        if (count($roles) === 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Phải chọn ít nhất một vai trò');
        }

        $roleMap = $this->getRoleMap();
        $cleanRoles = array_values(array_unique(array_map('strtoupper', array_map('strval', $roles))));
        foreach ($cleanRoles as $rc) {
            if (!isset($roleMap[$rc])) {
                throw new ApiException(400, 'VALIDATION_ERROR', "Vai trò không hợp lệ: {$rc}");
            }
        }

        $this->pdo->beginTransaction();
        try {
            $wasOwner = in_array('OWNER', $existing['roles'], true);
            $willBeOwner = in_array('OWNER', $cleanRoles, true);

            if ($wasOwner && !$willBeOwner && $existing['status'] === 'ACTIVE') {
                if ($this->countActiveOwners() <= 1) {
                    $this->pdo->rollBack();
                    throw new ApiException(409, 'LAST_OWNER', 'Hệ thống phải còn ít nhất một Chủ cửa hàng đang hoạt động');
                }
            }

            $this->pdo->prepare("DELETE FROM user_role WHERE user_id = ?")->execute([$targetId]);
            $ins = $this->pdo->prepare("INSERT INTO user_role (user_id, role_id) VALUES (?, ?)");
            foreach ($cleanRoles as $rc) {
                $ins->execute([$targetId, $roleMap[$rc]]);
            }

            $this->audit->log(
                $actorId,
                'ROLE_CHANGE',
                'USER_ROLE',
                $targetId,
                ['roles' => $existing['roles']],
                ['roles' => $cleanRoles],
                'Thay đổi vai trò tài khoản'
            );

            $this->pdo->commit();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return $this->getUserById($targetId);
    }

    /**
     * Đặt lại mật khẩu ngẫu nhiên, hiển thị một lần (AC6.5).
     * @return array{user_id: int, username: string, temporary_password: string}
     */
    public function resetPassword(int $actorId, int $targetId): array
    {
        $existing = $this->getUserById($targetId);
        $tempPass = self::generateTemporaryPassword();
        $hash     = password_hash($tempPass, PASSWORD_BCRYPT, ['cost' => 10]);

        $this->pdo->beginTransaction();
        try {
            $this->pdo->prepare("UPDATE user_account SET password_hash = ? WHERE user_id = ?")
                ->execute([$hash, $targetId]);

            $this->audit->log(
                $actorId,
                'PASSWORD_RESET',
                'USER_ACCOUNT',
                $targetId,
                null,
                ['username' => $existing['username']],
                'Đặt lại mật khẩu bởi Chủ cửa hàng'
            );

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }

        return [
            'user_id'            => $targetId,
            'username'           => $existing['username'],
            'temporary_password' => $tempPass,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function getUserById(int $userId): array
    {
        $stmt = $this->pdo->prepare("
            SELECT user_id, username, full_name, status, created_at
            FROM user_account
            WHERE user_id = ?
        ");
        $stmt->execute([$userId]);
        $u = $stmt->fetch();
        if (!$u) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy tài khoản');
        }

        $rStmt = $this->pdo->prepare("
            SELECT r.role_code
            FROM user_role ur
            JOIN role r ON r.role_id = ur.role_id
            WHERE ur.user_id = ?
            ORDER BY r.role_id ASC
        ");
        $rStmt->execute([$userId]);
        $roles = $rStmt->fetchAll(PDO::FETCH_COLUMN);

        return [
            'user_id'    => (int)$u['user_id'],
            'username'   => $u['username'],
            'full_name'  => $u['full_name'],
            'status'     => $u['status'],
            'roles'      => $roles,
            'created_at' => Response::isoDateTime($u['created_at']),
        ];
    }

    /**
     * @return array<string, int>
     */
    private function getRoleMap(): array
    {
        $rows = $this->pdo->query("SELECT role_code, role_id FROM role")->fetchAll();
        $map = [];
        foreach ($rows as $r) {
            $map[$r['role_code']] = (int)$r['role_id'];
        }
        return $map;
    }

    private function countActiveOwners(): int
    {
        $stmt = $this->pdo->query("
            SELECT COUNT(DISTINCT u.user_id)
            FROM user_account u
            JOIN user_role ur ON ur.user_id = u.user_id
            JOIN role r ON r.role_id = ur.role_id
            WHERE u.status = 'ACTIVE' AND r.role_code = 'OWNER'
        ");
        return (int)$stmt->fetchColumn();
    }

    public static function generateTemporaryPassword(int $length = 10): string
    {
        $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#';
        $max   = strlen($chars) - 1;
        $pwd   = '';
        for ($i = 0; $i < $length; $i++) {
            $pwd .= $chars[random_int(0, $max)];
        }
        return $pwd;
    }
}
