<?php
declare(strict_types=1);

namespace App\Common;

use DateTimeImmutable;
use DateTimeZone;

final class Response
{
    public static function json($data, int $status = 200): void
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    public static function noContent(): void
    {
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
