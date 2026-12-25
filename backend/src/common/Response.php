<?php
declare(strict_types=1);

namespace App\Common;

use DateTimeImmutable;
use DateTimeZone;

final class Response
{
    public static function emitSecurityHeaders(): void
    {
        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: SAMEORIGIN');
        header('Referrer-Policy: strict-origin-when-cross-origin');
        header('Permissions-Policy: camera=(self), microphone=()');
        header('X-XSS-Protection: 1; mode=block');
    }

    /**
     * @param mixed $data
     */
    public static function json($data, int $status = 200, int $cacheMaxAgeSeconds = 0, ?bool $cacheHit = null): void
    {
        self::emitSecurityHeaders();

        $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($json === false) {
            $json = '{}';
        }

        if ($cacheMaxAgeSeconds > 0 && $status === 200) {
            $etag = '"' . substr(sha1($json), 0, 16) . '"';
            header('Cache-Control: private, max-age=' . $cacheMaxAgeSeconds);
            header('ETag: ' . $etag);
            if ($cacheHit !== null) {
                header('X-Cache: ' . ($cacheHit ? 'HIT' : 'MISS'));
            }
            $ifNoneMatch = $_SERVER['HTTP_IF_NONE_MATCH'] ?? '';
            if ($ifNoneMatch !== '' && trim($ifNoneMatch) === $etag) {
                http_response_code(304);
                exit;
            }
        } else {
            header('Cache-Control: no-store, no-cache, must-revalidate');
            if ($cacheHit !== null) {
                header('X-Cache: ' . ($cacheHit ? 'HIT' : 'MISS'));
            }
        }

        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo $json;
        exit;
    }

    public static function noContent(): void
    {
        self::emitSecurityHeaders();
        header('Cache-Control: no-store');
        http_response_code(204);
        exit;
    }

    /**
     * @param array<string, mixed> $details
     */
    public static function error(int $status, string $code, string $message, array $details = []): void
    {
        $payload = [
            'code'    => $code,
            'message' => $message,
            'details' => (object)$details,
        ];
        self::json($payload, $status);
    }

    public static function isoDateTime(?string $mysqlDatetime): ?string
    {
        if ($mysqlDatetime === null || $mysqlDatetime === '') {
            return null;
        }
        $tz = new DateTimeZone('Asia/Ho_Chi_Minh');
        $dt = new DateTimeImmutable($mysqlDatetime, $tz);
        return $dt->format('Y-m-d\TH:i:s.vP');
    }
}
