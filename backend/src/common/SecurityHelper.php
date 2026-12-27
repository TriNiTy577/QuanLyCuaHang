<?php
declare(strict_types=1);

namespace App\Common;

final class SecurityHelper
{
    public static function applyHeaders(): void
    {
        if (headers_sent()) {
            return;
        }
        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: DENY');
        header('Referrer-Policy: strict-origin-when-cross-origin');
        header('Permissions-Policy: geolocation=(), microphone=()');
        header_remove('X-Powered-By');
    }

    public static function isAllowedLocalOrigin(string $origin): bool
    {
        return (bool)preg_match('/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i', $origin);
    }

    public static function sanitizeCsvCell(mixed $value): string
    {
        $str = (string)$value;
        $trimmed = ltrim($str);
        if ($trimmed !== '' && in_array($trimmed[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'" . $str;
        }
        return $str;
    }
}