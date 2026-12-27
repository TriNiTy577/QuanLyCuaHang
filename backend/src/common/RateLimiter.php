<?php
declare(strict_types=1);

namespace App\Common;

final class RateLimiter
{
    private string $dir;

    public function __construct(?string $dir = null)
    {
        $this->dir = rtrim($dir ?? dirname(__DIR__, 2) . '/storage/cache/ratelimit', '/\\');
        if (!is_dir($this->dir)) {
            @mkdir($this->dir, 0775, true);
        }
    }

    /**
     * @return array{allowed: bool, limit: int, remaining: int, retry_after: int}
     */
    public function attempt(string $identifier, int $maxRequests = 120, int $windowSeconds = 60): array
    {
        $file   = $this->dir . DIRECTORY_SEPARATOR . sha1($identifier) . '.rl.json';
        $now    = time();
        $cutoff = $now - $windowSeconds;

        $fp = @fopen($file, 'c+');
        if ($fp === false) {
            return ['allowed' => true, 'limit' => $maxRequests, 'remaining' => $maxRequests, 'retry_after' => 0];
        }

        flock($fp, LOCK_EX);
        $raw = stream_get_contents($fp);
        $timestamps = json_decode($raw ?: '[]', true);
        if (!is_array($timestamps)) {
            $timestamps = [];
        }

        $timestamps = array_values(array_filter(
            $timestamps,
            static fn($ts): bool => is_int($ts) && $ts > $cutoff
        ));

        $allowed = count($timestamps) < $maxRequests;
        if ($allowed) {
            $timestamps[] = $now;
        }

        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, (string)json_encode($timestamps));
        fflush($fp);
        flock($fp, LOCK_UN);
        fclose($fp);

        $remaining  = max(0, $maxRequests - count($timestamps));
        $retryAfter = (!$allowed && isset($timestamps[0])) ? max(1, ($timestamps[0] + $windowSeconds) - $now) : 0;

        if (!headers_sent()) {
            header("X-RateLimit-Limit: {$maxRequests}");
            header("X-RateLimit-Remaining: {$remaining}");
            if (!$allowed) {
                header("Retry-After: {$retryAfter}");
            }
        }

        return [
            'allowed'     => $allowed,
            'limit'       => $maxRequests,
            'remaining'   => $remaining,
            'retry_after' => $retryAfter,
        ];
    }

    public static function clientIp(): string
    {
        return (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    }
}