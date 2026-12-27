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
$totalRequests = max(10, (int)($opts['requests'] ?? 40));

$cookieFile = sys_get_temp_dir() . '/taphoa_qa_cookie_' . uniqid() . '.txt';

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
echo sprintf("[%s] Chan /categories khi chua dang nhap -> HTTP %d\n", $unauth['status'] === 401 ? 'PASS' : 'FAIL', $unauth['status']);

// 1b. Chặn Origin giả mạo localhost.evil.com
$evilCors = httpReq($apiBase . '/health', 'GET', ['Origin: http://localhost.evil.com']);
$leakedOrigin = $evilCors['headers']['access-control-allow-origin'] ?? '';
echo sprintf("[%s] Chan CORS gia mao localhost.evil.com -> ACAO='%s'\n", $leakedOrigin === '' ? 'PASS' : 'FAIL', $leakedOrigin);

// 1c. Kiểm tra Security Headers
foreach (['x-content-type-options', 'x-frame-options', 'referrer-policy'] as $h) {
    $val = $evilCors['headers'][$h] ?? '';
    echo sprintf("[%s] Header %-24s -> %s\n", $val !== '' ? 'PASS' : 'FAIL', $h, $val !== '' ? $val : 'THIEU');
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

// 1e. Kiểm tra tạo SKU giá âm (Bug #1)
$negSku = httpReq(
    $apiBase . '/skus',
    'POST',
    ['Content-Type: application/json'],
    json_encode(['sku_name' => 'Test Negative', 'unit' => 'cai', 'category_id' => 1, 'price' => -500]) ?: '{}',
    $cookieFile
);
echo sprintf("[%s] Chan tao SKU gia am (-500)       -> HTTP %d\n", $negSku['status'] === 400 ? 'PASS' : 'FAIL', $negSku['status']);

echo "\n=== 2. DO HIEU NANG & CACHE (/skus & /categories, {$totalRequests} reqs) ===\n";

foreach (['/categories', '/skus?page=1&size=20'] as $ep) {
    $latencies = [];
    $hits = 0;
    $misses = 0;
    $firstEtag = '';

    $wallStart = hrtime(true);
    for ($i = 0; $i < $totalRequests; $i++) {
        $r = httpReq($apiBase . $ep, 'GET', [], null, $cookieFile);
        $latencies[] = $r['ms'];
        $xc = strtoupper($r['headers']['x-cache'] ?? '');
        if ($xc === 'HIT') {
            $hits++;
        } elseif ($xc === 'MISS') {
            $misses++;
        }
        if ($firstEtag === '' && !empty($r['headers']['etag'])) {
            $firstEtag = $r['headers']['etag'];
        }
    }
    $wallSec = max(0.001, (hrtime(true) - $wallStart) / 1e9);

    sort($latencies);
    $avg = array_sum($latencies) / count($latencies);
    $p95 = $latencies[(int)floor(0.95 * (count($latencies) - 1))];

    // Test ETag 304 Not Modified
    $etagRes = $firstEtag !== ''
        ? httpReq($apiBase . $ep, 'GET', ["If-None-Match: {$firstEtag}"], null, $cookieFile)
        : ['status' => 0];

    echo sprintf(
        "%-22s | RPS: %6.1f | Avg: %6.2f ms | P95: %6.2f ms | HIT/MISS: %d/%d | ETag 304: %s\n",
        $ep,
        $totalRequests / $wallSec,
        $avg,
        $p95,
        $hits,
        $misses,
        $etagRes['status'] === 304 ? 'PASS' : 'FAIL(' . $etagRes['status'] . ')'
    );
}

@unlink($cookieFile);