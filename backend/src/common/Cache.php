<?php
declare(strict_types=1);

namespace App\Common;

final class Cache
{
    private string $dir;
    private bool $enabled;

    public function __construct(?string $cacheDir = null, ?bool $enabled = null)
    {
        $this->dir = rtrim($cacheDir ?? dirname(__DIR__, 2) . '/storage/cache', '/\\');
        $envEnabled = Env::getBool('CACHE_ENABLED', true);
        $this->enabled = $enabled ?? $envEnabled;

        if ($this->enabled && !is_dir($this->dir)) {
            @mkdir($this->dir, 0775, true);
        }
    }

    public function get(string $key, mixed $default = null): mixed
    {
        if (!$this->enabled) {
            return $default;
        }
        $path = $this->pathFor($key);
        if (!is_file($path)) {
            return $default;
        }
        $raw = @file_get_contents($path);
        if ($raw === false) {
            return $default;
        }
        $payload = json_decode($raw, true);
        if (!is_array($payload) || !isset($payload['expires_at']) || $payload['expires_at'] <= time()) {
            @unlink($path);
            return $default;
        }
        return $payload['data'] ?? $default;
    }

    /**
     * @param string[] $tags
     */
    public function set(string $key, mixed $value, int $ttlSeconds = 60, array $tags = []): bool
    {
        if (!$this->enabled || $ttlSeconds <= 0) {
            return false;
        }
        $payload = [
            'tags'       => array_values(array_unique($tags)),
            'expires_at' => time() + $ttlSeconds,
            'data'       => $value,
        ];
        $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($json === false) {
            return false;
        }
        return @file_put_contents($this->pathFor($key), $json, LOCK_EX) !== false;
    }

    /**
     * @param string[] $tags
     */
    public function remember(string $key, int $ttlSeconds, callable $callback, array $tags = []): mixed
    {
        if (!$this->enabled) {
            if (!headers_sent()) {
                header('X-Cache: BYPASS');
            }
            return $callback();
        }
        $miss = '__TAPHOA_CACHE_MISS__';
        $cached = $this->get($key, $miss);
        if ($cached !== $miss) {
            if (!headers_sent()) {
                header('X-Cache: HIT');
            }
            return $cached;
        }

        $data = $callback();
        $stored = $this->set($key, $data, $ttlSeconds, $tags);
        if (!headers_sent()) {
            header($stored ? 'X-Cache: MISS' : 'X-Cache: ERROR');
        }
        return $data;
    }

    /**
     * @param string[] $tags
     */
    public function invalidateTags(array $tags): int
    {
        if (!is_dir($this->dir) || empty($tags)) {
            return 0;
        }
        $removed = 0;
        foreach (glob($this->dir . '/*.cache.json') ?: [] as $file) {
            $raw = @file_get_contents($file);
            if ($raw === false) {
                continue;
            }
            $payload = json_decode($raw, true);
            if (!is_array($payload)) {
                @unlink($file);
                continue;
            }
            $itemTags = $payload['tags'] ?? [];
            $expired  = ($payload['expires_at'] ?? 0) < time();
            if ($expired || count(array_intersect($tags, $itemTags)) > 0) {
                if (@unlink($file)) {
                    $removed++;
                }
            }
        }
        return $removed;
    }

    public static function handleEtag(mixed $data, int $maxAgeSeconds = 30): void
    {
        if (headers_sent()) {
            return;
        }
        $etag = '"' . sha1(json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '') . '"';
        header("ETag: {$etag}");
        header("Cache-Control: private, max-age={$maxAgeSeconds}, must-revalidate");

        $ifNoneMatch = trim((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''));
        if ($ifNoneMatch === $etag) {
            http_response_code(304);
            exit;
        }
    }

    private function pathFor(string $key): string
    {
        return $this->dir . DIRECTORY_SEPARATOR . sha1($key) . '.cache.json';
    }
}