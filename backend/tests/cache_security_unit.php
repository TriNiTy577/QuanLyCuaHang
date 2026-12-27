<?php
declare(strict_types=1);

// Chạy offline. Chỉ dùng dữ liệu tạm của chính lần kiểm thử này.
if (PHP_SAPI !== 'cli') exit(2);
use App\Common\Cache;
use App\Common\RateLimiter;
use App\Common\SecurityHelper;
use App\Report\AlertAndReportService;
foreach (['Env', 'Cache', 'RateLimiter', 'SecurityHelper'] as $name) {
    require_once dirname(__DIR__) . '/src/common/' . $name . '.php';
}
require_once dirname(__DIR__) . '/src/report/AlertAndReportService.php';
$dir = sys_get_temp_dir() . '/taphoa-unit-' . bin2hex(random_bytes(8));
if (!mkdir($dir, 0700)) exit(2);
$checks = [];
try {
    $cache = new Cache($dir, true);
    $counter = 0;
    $fn = static function () use (&$counter): int { return ++$counter; };
    $a = $cache->remember('a', 60, $fn, ['group']);
    $b = $cache->remember('a', 60, $fn, ['group']);
    $checks['cache_reuse'] = $a === 1 && $b === 1 && $counter === 1;
    $cache->set('b', 99, 60, ['other']);
    $checks['invalidate_tag'] = $cache->invalidateTags(['group']) === 1 && $cache->get('a') === null && $cache->get('b') === 99;
    $off = new Cache($dir, false);
    $checks['cache_disabled'] = $off->get('b') === null && !$off->set('b', 1);
    $checks['origin_policy'] = SecurityHelper::isAllowedLocalOrigin('http://localhost:5173') && !SecurityHelper::isAllowedLocalOrigin('https://localhost.example.invalid');
    $csv = AlertAndReportService::formatCsvWithBom(['Ten', 'So'], [['=1+1', -2]]);
    $checks['csv_safe_text_and_number'] = str_starts_with($csv, "\xEF\xBB\xBF") && str_contains($csv, "'=1+1,-2");
    $limit = new RateLimiter($dir);
    $first = true;
    for ($i=0; $i<15; $i++) {
        $result = $limit->attempt('offline-test', 15, 60);
        $first = $first && $result['allowed'];
    }
    $next = $limit->attempt('offline-test', 15, 60);
    $checks['rate_limit_15_16'] = $first && !$next['allowed'] && $next['retry_after'] >= 1;
} finally {
    foreach (glob($dir . '/*') ?: [] as $file) unlink($file);
    rmdir($dir);
}
foreach ($checks as $name => $ok) echo ($ok ? '[PASS] ' : '[FAIL] ') . $name . PHP_EOL;
exit(in_array(false, $checks, true) ? 1 : 0);
