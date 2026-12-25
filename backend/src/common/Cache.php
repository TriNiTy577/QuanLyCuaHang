<?php
declare(strict_types=1);

namespace App\Common;

/**
 * Lớp Cache nhẹ dùng chung cho Backend (ưu tiên APCu nếu bật, dự phòng File Cache nguyên tử theo TTL).
 * Hỗ trợ xóa theo tiền tố (prefix invalidation) và đếm giới hạn tần suất (Rate Limiting).
 */
final class Cache
{
    private static ?string $dirOverride = null;
    private static bool $lastHit = false;

    public static function dir(): string
    {
        if (self::$dirOverride !== null) {
            return self::$dirOverride;
        }
        return dirname(__DIR__, 2) . '/storage/cache';
    }

    public static function setDir(?string $dir): void
    {
        self::$dirOverride = $dir;
    }

    public static function lastHit(): bool
    {
        return self::$lastHit;
    }

    private static function useApcu(): bool
    {
        return function_exists('apcu_enabled') && apcu_enabled();
    }

    private static function keyPath(string $key): string
    {
        $safe = preg_replace('/[^a-zA-Z0-9_.-]/', '_', $key);
        return self::dir() . '/' . $safe . '.json';
    }

    /**
     * @return mixed|null Trả về null nếu miss hoặc hết hạn
     */
    public static function get(string $key)
    {
        if (self::useApcu()) {
            $ok = false;
            $val = apcu_fetch('taphoa_' . $key, $ok);
            if ($ok) {
                self::$lastHit = true;
                return $val;
            }
            self::$lastHit = false;
            return null;
        }

        $path = self::keyPath($key);
        if (!is_file($path)) {
            self::$lastHit = false;
            return null;
        }

        $raw = @file_get_contents($path);
        if ($raw === false) {
            self::$lastHit = false;
            return null;
        }

        $entry = json_decode($raw, true);
        if (!is_array($entry) || !array_key_exists('exp', $entry) || !array_key_exists('val', $entry)) {
            self::$lastHit = false;
            return null;
        }

        if ($entry['exp'] > 0 && time() > (int)$entry['exp']) {
            @unlink($path);
            self::$lastHit = false;
            return null;
        }

        self::$lastHit = true;
        return $entry['val'];
    }

    /**
     * @param mixed $value
     */
    public static function set(string $key, $value, int $ttlSeconds = 60): void
    {
        if (self::useApcu()) {
            apcu_store('taphoa_' . $key, $value, max(1, $ttlSeconds));
            return;
        }

        $dir = self::dir();
        if (!is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }

        $exp = $ttlSeconds > 0 ? time() + $ttlSeconds : 0;
        $payload = json_encode(['exp' => $exp, 'val' => $value], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($payload === false) {
            return;
        }

        $path = self::keyPath($key);
        $tmp  = $path . '.' . uniqid('', true) . '.tmp';
        if (@file_put_contents($tmp, $payload, LOCK_EX) !== false) {
            @rename($tmp, $path);
        }
    }

    /**
     * Lấy từ cache; nếu miss thì gọi $loader() để tính và lưu cache.
     * @return mixed
     */
    public static function remember(string $key, int $ttlSeconds, callable $loader)
    {
        $cached = self::get($key);
        if ($cached !== null) {
            return $cached;
        }
        $val = $loader();
        self::set($key, $val, $ttlSeconds);
        self::$lastHit = false;
        return $val;
    }

    public static function delete(string $key): void
    {
        if (self::useApcu()) {
            apcu_delete('taphoa_' . $key);
        }
        $path = self::keyPath($key);
        if (is_file($path)) {
            @unlink($path);
        }
    }

    public static function clearPrefix(string $prefix): void
    {
        if (self::useApcu() && class_exists('APCUIterator')) {
            $iter = new \APCUIterator('/^taphoa_' . preg_quote($prefix, '/') . '/');
            foreach ($iter as $item) {
                apcu_delete($item['key']);
            }
        }

        $dir = self::dir();
        if (!is_dir($dir)) {
            return;
        }
        $safePrefix = preg_replace('/[^a-zA-Z0-9_.-]/', '_', $prefix);
        foreach (glob($dir . '/' . $safePrefix . '*.json') ?: [] as $file) {
            @unlink($file);
        }
    }

    public static function flush(): void
    {
        if (self::useApcu() && class_exists('APCUIterator')) {
            $iter = new \APCUIterator('/^taphoa_/');
            foreach ($iter as $item) {
                apcu_delete($item['key']);
            }
        }
        $dir = self::dir();
        if (!is_dir($dir)) {
            return;
        }
        foreach (glob($dir . '/*.json') ?: [] as $file) {
            @unlink($file);
        }
    }

    /**
     * Vô hiệu hóa các cache báo cáo & cảnh báo mỗi khi dữ liệu bán hàng / kho / ca / giá thay đổi.
     */
    public static function invalidateReportCaches(): void
    {
        self::clearPrefix('dashboard_');
        self::clearPrefix('alerts_');
        self::clearPrefix('report_');
    }

    /**
     * Đếm số lần thất bại trong cửa sổ thời gian (phục vụ chống Brute-Force).
     * @return array{count: int, retry_after: int}
     */
    public static function checkRateLimit(string $bucketKey, int $maxAttempts, int $windowSeconds): array
    {
        $state = self::get('rl_' . $bucketKey);
        if (!is_array($state) || !isset($state['count'], $state['reset_at'])) {
            return ['count' => 0, 'retry_after' => 0];
        }
        $now = time();
        if ($now > (int)$state['reset_at']) {
            self::delete('rl_' . $bucketKey);
            return ['count' => 0, 'retry_after' => 0];
        }
        $retryAfter = max(0, (int)$state['reset_at'] - $now);
        return [
            'count'       => (int)$state['count'],
            'retry_after' => ((int)$state['count'] >= $maxAttempts) ? $retryAfter : 0,
        ];
    }

    public static function recordRateLimitHit(string $bucketKey, int $windowSeconds): int
    {
        $now = time();
        $state = self::get('rl_' . $bucketKey);
        if (!is_array($state) || !isset($state['count'], $state['reset_at']) || $now > (int)$state['reset_at']) {
            $state = ['count' => 1, 'reset_at' => $now + $windowSeconds];
        } else {
            $state['count'] = (int)$state['count'] + 1;
        }
        $ttl = max(1, (int)$state['reset_at'] - $now);
        self::set('rl_' . $bucketKey, $state, $ttl);
        return (int)$state['count'];
    }

    public static function resetRateLimit(string $bucketKey): void
    {
        self::delete('rl_' . $bucketKey);
    }
}
