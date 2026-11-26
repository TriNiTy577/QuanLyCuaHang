<?php
declare(strict_types=1);

namespace App\Common;

final class Jwt
{
    public const COOKIE_NAME = 'taphoa_token';

    public static function encode(int $userId): string
    {
        $secret = Env::get('JWT_SECRET', 'taphoa-dev-secret-key-change-me-in-production-2026');
        $ttl    = Env::getInt('JWT_TTL_SECONDS', 28800); // 8 giờ
        $now    = time();

        $header  = self::base64UrlEncode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
        $payload = self::base64UrlEncode(json_encode([
            'uid' => $userId,
            'iat' => $now,
            'exp' => $now + $ttl,
        ]));

        $signature = self::base64UrlEncode(hash_hmac('sha256', "{$header}.{$payload}", $secret, true));
        return "{$header}.{$payload}.{$signature}";
    }

    /**
     * Trả về user_id nếu token hợp lệ và chưa hết hạn, ngược lại trả null.
     */
    public static function decodeUserId(string $token): ?int
    {
        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            return null;
        }
        [$header, $payload, $signature] = $parts;
        $secret = Env::get('JWT_SECRET', 'taphoa-dev-secret-key-change-me-in-production-2026');
        $expected = self::base64UrlEncode(hash_hmac('sha256', "{$header}.{$payload}", $secret, true));

        if (!hash_equals($expected, $signature)) {
            return null;
        }

        $decoded = json_decode(self::base64UrlDecode($payload), true);
        if (!is_array($decoded) || !isset($decoded['uid'], $decoded['exp'])) {
            return null;
        }
        if ((int)$decoded['exp'] < time()) {
            return null;
        }
        return (int)$decoded['uid'];
    }

    public static function setAuthCookie(string $token): void
    {
        $ttl    = Env::getInt('JWT_TTL_SECONDS', 28800);
        $secure = Env::getBool('APP_COOKIE_SECURE', false);
        setcookie(self::COOKIE_NAME, $token, [
            'expires'  => time() + $ttl,
            'path'     => '/',
            'httponly' => true,
            'samesite' => 'Strict',
            'secure'   => $secure,
        ]);
    }

    public static function clearAuthCookie(): void
    {
        $secure = Env::getBool('APP_COOKIE_SECURE', false);
        setcookie(self::COOKIE_NAME, '', [
            'expires'  => time() - 3600,
            'path'     => '/',
            'httponly' => true,
            'samesite' => 'Strict',
            'secure'   => $secure,
        ]);
    }

    private static function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private static function base64UrlDecode(string $data): string
    {
        $pad = strlen($data) % 4;
        if ($pad > 0) {
            $data .= str_repeat('=', 4 - $pad);
        }
        return base64_decode(strtr($data, '-_', '+/')) ?: '';
    }
}
