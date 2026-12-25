<?php
declare(strict_types=1);

namespace App\Auth;

use App\Audit\AuditService;
use App\Common\ApiException;
use App\Common\Cache;
use App\Common\Jwt;
use App\Common\Request;
use App\Common\Response;
use PDO;

final class AuthService
{
    private PDO $pdo;
    private AuditService $audit;

    public function __construct(PDO $pdo, AuditService $audit)
    {
        $this->pdo   = $pdo;
        $this->audit = $audit;
    }

    /**
     * Đăng nhập (AC1.1, AC1.3, AC6.4)
     * @return array{user: array<string, mixed>, token: string}
     */
    public function login(string $username, string $password, string $clientIp = 'cli'): array
    {
        $username = trim($username);
        if ($username === '' || $password === '') {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập tên đăng nhập và mật khẩu');
        }

        // Chống Brute-Force: tối đa 5 lần đăng nhập sai trong 15 phút theo username + IP
        $rlBucket = 'login_' . sha1(strtolower($username) . '|' . $clientIp);
        $rlState = Cache::checkRateLimit($rlBucket, 5, 900);
        if ($rlState['retry_after'] > 0) {
            $mins = max(1, (int)ceil($rlState['retry_after'] / 60));
            $this->audit->log(null, 'LOGIN_RATE_LIMITED', 'USER_ACCOUNT', null, null, [
                'username' => $username,
                'ip'       => $clientIp,
            ], 'Vượt quá 5 lần đăng nhập sai liên tiếp');
            throw new ApiException(429, 'TOO_MANY_REQUESTS', "Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau {$mins} phút.", [
                'retry_after' => $rlState['retry_after'],
            ]);
        }

        $stmt = $this->pdo->prepare("
            SELECT user_id, username, password_hash, full_name, status, created_at
            FROM user_account
            WHERE LOWER(username) = LOWER(?)
        ");
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if (!$user) {
            Cache::recordRateLimitHit($rlBucket, 900);
            $this->audit->log(null, 'LOGIN_FAILED', 'USER_ACCOUNT', null, null, ['username' => $username], 'Sai tên đăng nhập');
            throw new ApiException(401, 'BAD_CREDENTIALS', 'Sai tài khoản hoặc mật khẩu');
        }

        if ($user['status'] === 'LOCKED') {
            $this->audit->log((int)$user['user_id'], 'LOGIN_FAILED', 'USER_ACCOUNT', (int)$user['user_id'], null, null, 'Tài khoản đã bị khóa');
            throw new ApiException(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa, vui lòng liên hệ Chủ cửa hàng');
        }

        if (!password_verify($password, $user['password_hash'])) {
            Cache::recordRateLimitHit($rlBucket, 900);
            $this->audit->log((int)$user['user_id'], 'LOGIN_FAILED', 'USER_ACCOUNT', (int)$user['user_id'], null, null, 'Sai mật khẩu');
            throw new ApiException(401, 'BAD_CREDENTIALS', 'Sai tài khoản hoặc mật khẩu');
        }

        Cache::resetRateLimit($rlBucket);
        $roles = $this->loadUserRoles((int)$user['user_id']);
        $token = Jwt::encode((int)$user['user_id']);

        return [
            'token' => $token,
            'user'  => [
                'user_id'    => (int)$user['user_id'],
                'username'   => $user['username'],
                'full_name'  => $user['full_name'],
                'status'     => $user['status'],
                'roles'      => $roles,
                'created_at' => Response::isoDateTime($user['created_at']),
            ],
        ];
    }

    /**
     * Nạp lại tài khoản và vai trò từ CSDL ở mỗi request (AC6.3, AC6.4).
     * @return array{user_id: int, username: string, full_name: string, status: string, roles: string[], created_at: ?string}
     */
    public function authenticate(Request $request): array
    {
        $token = $request->cookies[Jwt::COOKIE_NAME] ?? '';
        if ($token === '') {
            throw new ApiException(401, 'UNAUTHENTICATED', 'Vui lòng đăng nhập để tiếp tục');
        }

        $userId = Jwt::decodeUserId($token);
        if ($userId === null) {
            throw new ApiException(401, 'UNAUTHENTICATED', 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn');
        }

        $stmt = $this->pdo->prepare("
            SELECT user_id, username, full_name, status, created_at
            FROM user_account
            WHERE user_id = ?
        ");
        $stmt->execute([$userId]);
        $user = $stmt->fetch();

        if (!$user) {
            throw new ApiException(401, 'UNAUTHENTICATED', 'Tài khoản không tồn tại');
        }

        if ($user['status'] === 'LOCKED') {
            throw new ApiException(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa, vui lòng liên hệ Chủ cửa hàng');
        }

        $roles = $this->loadUserRoles((int)$user['user_id']);
        return [
            'user_id'    => (int)$user['user_id'],
            'username'   => $user['username'],
            'full_name'  => $user['full_name'],
            'status'     => $user['status'],
            'roles'      => $roles,
            'created_at' => Response::isoDateTime($user['created_at']),
        ];
    }

    /**
     * Kiểm tra quyền theo hợp các vai trò (AC1.2, AC1.4).
     * Nếu không đủ quyền -> ghi AUDIT_LOG ACCESS_DENIED và ném 403 FORBIDDEN.
     *
     * @param string[] $allowedRoles
     * @return array{user_id: int, username: string, full_name: string, status: string, roles: string[], created_at: ?string}
     */
    public function requireRoles(Request $request, array $allowedRoles): array
    {
        $user = $this->authenticate($request);
        if (empty($allowedRoles)) {
            return $user;
        }
        $intersect = array_intersect($user['roles'], $allowedRoles);
        if (empty($intersect)) {
            $this->audit->log(
                $user['user_id'],
                'ACCESS_DENIED',
                'API',
                null,
                null,
                [
                    'method'         => $request->method,
                    'path'           => $request->path,
                    'user_roles'     => $user['roles'],
                    'required_roles' => $allowedRoles,
                ],
                'Truy cập API ngoài quyền hạn'
            );
            throw new ApiException(403, 'FORBIDDEN', 'Không đủ quyền');
        }
        return $user;
    }

    /**
     * @return string[]
     */
    public function loadUserRoles(int $userId): array
    {
        $stmt = $this->pdo->prepare("
            SELECT r.role_code
            FROM user_role ur
            JOIN role r ON r.role_id = ur.role_id
            WHERE ur.user_id = ?
            ORDER BY r.role_id ASC
        ");
        $stmt->execute([$userId]);
        return $stmt->fetchAll(PDO::FETCH_COLUMN);
    }
}
