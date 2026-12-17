<?php
declare(strict_types=1);

namespace App\Common;

final class Request
{
    public string $method;
    public string $path;
    public string $rawBody;
    /** @var array<string, string> */
    public array $headers;
    /** @var array<string, mixed> */
    public array $query;
    /** @var array<string, mixed> */
    public array $body;
    /** @var array<string, string> */
    public array $cookies;
    /** @var array<string, mixed> */
    public array $files;
    /** @var array<string, string> */
    public array $params = [];

    /**
     * @param array<string, mixed> $query
     * @param array<string, mixed> $body
     * @param array<string, string> $cookies
     * @param array<string, mixed> $files
     */
    public function __construct(
        string $method,
        string $path,
        array $query = [],
        array $body = [],
        array $cookies = [],
        array $files = [],
        string $rawBody = '',
        array $headers = []
    ) {
        $this->method  = strtoupper($method);
        $this->path    = $path;
        $this->query   = $query;
        $this->body    = $body;
        $this->cookies = $cookies;
        $this->files   = $files;
        $this->rawBody = $rawBody;
        $this->headers = $headers;
    }

    public function header(string $name): string
    {
        $target = strtolower($name);
        foreach ($this->headers as $k => $v) {
            if (strtolower($k) === $target) {
                return (string)$v;
            }
        }
        return '';
    }

    public static function fromGlobals(): self
    {
        $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
        $uri    = $_SERVER['REQUEST_URI'] ?? '/';
        $path   = parse_url($uri, PHP_URL_PATH) ?: '/';

        if (preg_match('#/api/v1(/.*)?$#', $path, $m)) {
            $path = $m[1] ?? '/';
        }
        $path = '/' . trim($path, '/');

        $raw = file_get_contents('php://input');
        $rawStr = $raw !== false ? $raw : '';
        $body = [];
        if (trim($rawStr) !== '') {
            $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
            if (str_contains($contentType, 'application/json') || str_starts_with(trim($rawStr), '{') || str_starts_with(trim($rawStr), '[')) {
                $decoded = json_decode($rawStr, true);
                if (is_array($decoded)) {
                    $body = $decoded;
                }
            }
        }
        if (empty($body) && !empty($_POST)) {
            $body = $_POST;
        }

        $headers = [];
        foreach ($_SERVER as $k => $v) {
            if (str_starts_with($k, 'HTTP_')) {
                $hName = str_replace('_', '-', strtolower(substr($k, 5)));
                $headers[$hName] = (string)$v;
            }
        }

        return new self($method, $path, $_GET, $body, $_COOKIE, $_FILES, $rawStr, $headers);
    }

    public function queryString(string $key, string $default = ''): string
    {
        return isset($this->query[$key]) ? trim((string)$this->query[$key]) : $default;
    }

    public function queryInt(string $key, int $default): int
    {
        if (!isset($this->query[$key]) || $this->query[$key] === '') {
            return $default;
        }
        return (int)$this->query[$key];
    }

    public function paramInt(string $key): int
    {
        if (!isset($this->params[$key]) || !ctype_digit($this->params[$key])) {
            throw new ApiException(400, 'VALIDATION_ERROR', "Tham số {$key} không hợp lệ");
        }
        return (int)$this->params[$key];
    }
}
