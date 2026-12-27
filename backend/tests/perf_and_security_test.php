<?php
declare(strict_types=1);

/**
 * Cách chạy (khi XAMPP Apache đang bật):
 *   php backend/tests/perf_and_security_test.php --base=http://localhost/taphoa/api/v1 --user=owner --pass=Owner@123 --requests=40
 */

$opts = getopt('', ['base::', 'user::', 'pass::', 'requests::']);
$apiBase = rtrim((string)($opts['base'] ?? 'http://localhost/taphoa/api/v1'), '/');
$username = (string)($opts['user'] ?? 'owner');
$password = (string)($opts['pass'] ?? 'Owner@123');
$totalRequests = min(80, max(10, (int)($opts['requests'] ?? 40)));
if (PHP_SAPI !== 'cli' || !preg_match('~^https?://(?:localhost|127[.]0[.]0[.]1)(?::[0-9]+)?/taphoa/api/v1$~D', $apiBase)) {
    exit(2);
}
if (!extension_loaded('curl')) {
    fwrite(STDERR, "Can bat extension curl trong php.ini.\n");
    exit(2);
}
$failed = 0;

$cookieFile = tempnam(sys_get_temp_dir(), 'taphoa_qa_');
if ($cookieFile === false) exit(2);
register_shutdown_function(static function () use ($cookieFile): void {
    if (is_file($cookieFile)) @unlink($cookieFile);
});

function httpReq(
    string $url,
    string $method = 'GET',
    array $headers = [],
    ?string $body = null,
    ?string $cookieJar = null
): array {
    $ch = curl_init($url);
    $respHeaders = [];
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST  => $method,
        CURLOPT_HTTPHEADER     => $headers,
        CURLOPT_TIMEOUT        => 15,
        CURLOPT_HEADERFUNCTION => static function ($curl, string $line) use (&$respHeaders): int {
            $parts = explode(':', $line, 2);
            if (count($parts) === 2) {
                $respHeaders[strtolower(trim($parts[0]))] = trim($parts[1]);
            }
            return strlen($line);
        },
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    }
    if ($cookieJar !== null) {
        curl_setopt($ch, CURLOPT_COOKIEJAR, $cookieJar);
        curl_setopt($ch, CURLOPT_COOKIEFILE, $cookieJar);
    }

    $start = hrtime(true);
    $resp = curl_exec($ch);
    $ms = (hrtime(true) - $start) / 1e6;
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    return ['status' => $status, 'ms' => $ms, 'headers' => $respHeaders, 'body' => (string)$resp];
}

echo "=== 1. KIEM THU BAO MAT ({$apiBase}) ===\n";

// 1a. Chặn truy cập chưa đăng nhập
$unauth = httpReq($apiBase . '/categories');
if ($unauth['status'] !== 401) $failed++;
echo sprintf("[%s] Chan /categories khi chua dang nhap -> HTTP %d\n", $unauth['status'] === 401 ? 'PASS' : 'FAIL', $unauth['status']);

// 1b. Chặn Origin giả mạo localhost.evil.com
$evilCors = httpReq($apiBase . '/health', 'GET', ['Origin: http://localhost.evil.com']);
$leakedOrigin = $evilCors['headers']['access-control-allow-origin'] ?? '';
if ($evilCors['status'] !== 200 || $leakedOrigin !== '') $failed++;
echo sprintf("[%s] Chan CORS gia mao localhost.evil.com -> ACAO='%s'\n", $evilCors['status'] === 200 && $leakedOrigin === '' ? 'PASS' : 'FAIL', $leakedOrigin);

// 1c. Kiểm tra Security Headers
foreach (['x-content-type-options' => 'nosniff', 'x-frame-options' => 'DENY',
    'referrer-policy' => 'strict-origin-when-cross-origin',
    'permissions-policy' => 'geolocation=(), microphone=()'] as $h => $expected) {
    $val = $evilCors['headers'][$h] ?? '';
    if ($val !== $expected) $failed++;
    printf("[%s] Header %s = %s\n", $val === $expected ? 'PASS' : 'FAIL', $h, $val ?: 'THIEU');
}

// 1d. Đăng nhập lấy cookie
$login = httpReq(
    $apiBase . '/auth/login',
    'POST',
    ['Content-Type: application/json'],
    json_encode(['username' => $username, 'password' => $password]) ?: '{}',
    $cookieFile
);
echo sprintf("[%s] Dang nhap tai khoan %-13s -> HTTP %d\n", $login['status'] === 200 ? 'PASS' : 'FAIL', $username, $login['status']);

if ($login['status'] !== 200) {
    echo "Khong dang nhap duoc, dung do hieu nang. Hay truyen --user=... --pass=...\n";
    @unlink($cookieFile);
    exit(1);
}


// HTTP benchmark chỉ đọc sau khi đăng nhập. SKU có tồn động, dùng làm nhóm đối chứng.
foreach (['/categories', '/skus?page=1&size=20'] as $ep) {
    $ms = [];
    $codes = [];
    $cache = [];
    $etag = '';
    $start = hrtime(true);
    for ($i = 0; $i < $totalRequests; $i++) {
        $r = httpReq($apiBase . $ep, 'GET', [], null, $cookieFile);
        $status = $r['status'];
        $codes[$status] = ($codes[$status] ?? 0) + 1;
        $payload = json_decode($r['body'], true);
        if ($status !== 200 || !is_array($payload['items'] ?? null)) continue;
        $ms[] = $r['ms'];
        $state = strtoupper($r['headers']['x-cache'] ?? 'NONE');
        $cache[$state] = ($cache[$state] ?? 0) + 1;
        $etag = $r['headers']['etag'] ?? '';
    }
    $elapsed = max(0.001, (hrtime(true) - $start) / 1e9);
    $n = count($ms);
    sort($ms);
    $ok = $n === $totalRequests;
    $conditional = 'N/A';
    if ($ep === '/categories') {
        $conditional = $etag !== '' ? httpReq($apiBase . $ep, 'GET', ['If-None-Match: ' . $etag], null, $cookieFile)['status'] : 0;
        $off = ($cache['BYPASS'] ?? 0) === $totalRequests;
        $warm = ($cache['HIT'] ?? 0) === $totalRequests - 1 && ($cache['MISS'] ?? 0) === 1;
        $hot = ($cache['HIT'] ?? 0) === $totalRequests;
        $ok = $ok && $conditional === 304 && ($off || $warm || $hot);
    }
    if (!$ok) $failed++;
    echo json_encode([
        'endpoint' => $ep, 'valid' => $n, 'requested' => $totalRequests,
        'http' => $codes, 'cache' => $cache, 'etag_status' => $conditional,
        'rps' => round($n / $elapsed, 2),
        'avg_ms' => $n ? round(array_sum($ms) / $n, 2) : null,
        'p95_ms' => $n ? round($ms[(int)ceil(0.95 * $n) - 1], 2) : null,
        'result' => $ok ? 'PASS' : 'FAIL'
    ], JSON_UNESCAPED_SLASHES) . PHP_EOL;
}
exit($failed ? 1 : 0);
