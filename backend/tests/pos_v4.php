<?php
declare(strict_types=1);

// CLI only. All sample orders go into a newly allocated, disposable local database.
if (PHP_SAPI !== 'cli') exit(2);
date_default_timezone_set('Asia/Ho_Chi_Minh');
spl_autoload_register(static function (string $class): void {
    if (!str_starts_with($class, 'App\\')) return;
    $parts = explode('\\', substr($class, 4));
    $file = dirname(__DIR__) . '/src/' . strtolower(array_shift($parts)) . '/' . implode('/', $parts) . '.php';
    if (is_file($file)) require_once $file;
});

use App\Common\ApiException;
use App\Auth\AuthService;
use App\Common\Jwt;
use App\Common\Request;
use App\Common\Cache;
use App\Common\Database;
use App\Common\Env;
use App\Payment\PaymentService;
use App\Payment\SimulatedGatewayAdapter;
use App\Sales\SalesService;
use App\Shift\ShiftService;
use App\Audit\AuditService;
use App\Inventory\InventoryService;
use App\Report\AlertAndReportService;
use App\Catalog\CategoryService;

function checkV4(string $name, bool $ok): void
{
    echo ($ok ? '[PASS] ' : '[FAIL] ') . $name . PHP_EOL;
    if (!$ok) throw new RuntimeException($name);
}

function rejectsV4(callable $fn, string $code): bool
{
    try {
        $fn();
    } catch (ApiException $error) {
        return $error->errorCode === $code;
    }
    return false;
}

function loadDataV4(string $name, string $db): void
{
    $argv = [$name, '--db=' . $db];
    // Do not include the demo password list in the test results.
    ob_start();
    try {
        require dirname(__DIR__, 2) . '/database/' . $name;
    } finally {
        ob_end_clean();
    }
}

function compareCacheV4(PDO $pdo, string $directory): void
{
    $categories = new CategoryService($pdo);
    $expected = $categories->listAll();
    foreach ([false, true] as $enabled) {
        $cache = new Cache($directory, $enabled);
        $calls = 0;
        $times = [];
        $fetch = static function () use (&$calls, $categories): array {
            ++$calls;
            return $categories->listAll();
        };
        for ($i = 0; $i < 40; ++$i) {
            $start = hrtime(true);
            $data = $cache->remember('categories:all', 300, $fetch, ['categories']);
            $times[] = (hrtime(true) - $start) / 1e6;
            if ($data !== $expected) throw new RuntimeException('CACHE_MISMATCH');
        }
        sort($times);
        $passed = $calls === ($enabled ? 1 : 40);
        echo json_encode(['endpoint' => 'CLI categories ' . ($enabled ? 'ON' : 'OFF'),
            'valid' => count($times), 'requested' => 40, 'db_calls' => $calls,
            'avg_ms' => round(array_sum($times) / count($times), 4), 'p95_ms' => round($times[37], 4),
            'result' => $passed ? 'PASS' : 'FAIL']) . PHP_EOL;
        checkV4('cache_' . ($enabled ? 'on' : 'off'), $passed);
    }
}

function checkPosV4(PDO $pdo): void
{
    $owner = (int)$pdo->query("SELECT user_id FROM user_account WHERE username = 'owner'")->fetchColumn();
    $other = (int)$pdo->query("SELECT user_id FROM user_account WHERE username = 'cashier'")->fetchColumn();
    $audit = new AuditService($pdo);
    // The three users were just created in the isolated fixture.
    putenv('JWT_SECRET=' . bin2hex(random_bytes(32)));
    $auth = new AuthService($pdo, $audit);
    $login = static function (string $user, string $pass) use ($auth): array {
        $session = $auth->login($user, $pass);
        $request = new Request('POST', '/orders', [], [], [Jwt::COOKIE_NAME => $session['token']]);
        return $auth->requireRoles($request, SalesService::POS_ROLES);
    };
    checkV4('B15_pos_roles', $login('owner', 'Owner@123')['user_id'] === $owner
        && $login('cashier', 'Cashier@123')['user_id'] === $other
        && rejectsV4(fn() => $login('warehouse', 'Warehouse@123'), 'FORBIDDEN'));
    $inv = new InventoryService($pdo);
    $shifts = new ShiftService($pdo, $audit);
    $sales = new SalesService($pdo, $inv, $audit);
    $gateway = new SimulatedGatewayAdapter(bin2hex(random_bytes(32)));
    $payments = new PaymentService($pdo, $inv, $sales, $audit, $gateway);
    $shift = $shifts->openShift($owner, 1000000);
    $id = $sales->createOrder($owner)['order_id'];
    $cart = $sales->addItem($id, ['code' => '8934673100015', 'quantity' => 6]);
    $preview = $cart['items'][0]['batches'];
    checkV4('B01_owner_fefo', $cart['subtotal'] === 192000 && array_column($preview, 'quantity') === [5, 1]);
    checkV4('B02_other_shift_denied', rejectsV4(fn() => $sales->setDiscount($other, $id, 1, 192000), 'FORBIDDEN')
        && rejectsV4(fn() => $sales->payCash($other, $id, 200000), 'FORBIDDEN')
        && rejectsV4(fn() => $sales->assertAccess($id, $other, true), 'FORBIDDEN')
        && rejectsV4(fn() => $sales->deleteItem($id, $cart['items'][0]['order_item_id'], $other), 'FORBIDDEN'));
    checkV4('B03_invalid_discount', rejectsV4(fn() => $sales->setDiscount($owner, $id, -1, 192000), 'INVALID_DISCOUNT')
        && rejectsV4(fn() => $sales->setDiscount($owner, $id, 192000, 192000), 'INVALID_DISCOUNT'));
    $sales->setDiscount($owner, $id, 12000, 192000);
    checkV4('B04_saved_discount', $sales->getOrder($id)['total_amount'] === 180000
        && (int)$pdo->query("SELECT COUNT(*) FROM audit_log WHERE action = 'ORDER_DISCOUNT'")->fetchColumn() === 1);
    checkV4('B05_stale_total', rejectsV4(fn() => $sales->payCash($owner, $id, 200000, null, 192000), 'ORDER_CHANGED')
        && rejectsV4(fn() => $payments->createQrPayment($owner, $id, 192000), 'ORDER_CHANGED'));
    checkV4('B06_short_cash', rejectsV4(fn() => $sales->payCash($owner, $id, 179999), 'CASH_INSUFFICIENT'));
    $paid = $sales->payCash($owner, $id, 200000, null, 180000);
    checkV4('B07_cash_fefo', $paid['payment']['amount'] === 180000 && $paid['change_amount'] === 20000
        && $paid['items'][0]['batches'] === $preview);
    checkV4('B08_paid_locked', rejectsV4(fn() => $sales->setDiscount($owner, $id, 0, 180000), 'ORDER_NOT_PAYABLE'));
    $draft = $sales->createOrder($owner);
    $id = $draft['order_id'];
    $cart = $sales->addItem($id, ['code' => '8934673100091', 'quantity' => 1]);
    $sales->setDiscount($owner, $id, 5000, 35000);
    $edited = $sales->updateItem($id, $cart['items'][0]['order_item_id'], 2, $owner);
    checkV4('B09_edit_reset', $edited['discount_amount'] === 0 && $edited['total_amount'] === 70000);
    $sales->setDiscount($owner, $id, 5000, 70000);
    $qr = $payments->createQrPayment($owner, $id, 65000);
    checkV4('B10_qr_net', $qr['amount'] === 65000
        && rejectsV4(fn() => $sales->setDiscount($owner, $id, 0, 65000), 'ORDER_NOT_PAYABLE')
        && rejectsV4(fn() => $payments->cancelQrPayment($other, $qr['payment_id']), 'FORBIDDEN'));
    $payments->cancelQrPayment($owner, $qr['payment_id']);
    checkV4('B11_qr_cancel', $sales->getOrder($id)['total_amount'] === 65000);
    $payments->createQrPayment($owner, $id, 65000);
    $body = json_encode(['bank_txn_id' => 'DEMO-V4-01', 'order_ref' => $draft['ref_code'], 'amount' => 65000], JSON_THROW_ON_ERROR);
    $payments->handleWebhook($body, $gateway->signPayload($body));
    $duplicate = $payments->handleWebhook($body, $gateway->signPayload($body));
    checkV4('B12_webhook_once', $duplicate['status'] === 'DUPLICATE_IGNORED' && $sales->getOrder($id)['status'] === 'PAID'
        && $inv->getAvailableQty($cart['items'][0]['sku_id']) === 13);
    $reports = new AlertAndReportService($pdo, $inv);
    $day = (string)$pdo->query('SELECT CURRENT_DATE()')->fetchColumn();
    $report = $reports->getRevenueReport($day, $day);
    checkV4('B13_report', $report['summary']['grand_total'] === 245000 && $report['summary']['order_count'] === 2);
    $closed = $shifts->closeShift($owner, $shift['shift_id'], 1180000);
    checkV4('B14_cash_drawer', $closed['variance'] === 0 && $closed['cash_sales'] === 180000 && $closed['qr_sales'] === 65000);
}

Env::load(dirname(__DIR__, 2) . '/.env');
$host = Env::get('DB_HOST', '127.0.0.1');
$port = (int)Env::get('DB_PORT', '3306');
if (!in_array($host, ['127.0.0.1', 'localhost'], true) || $port < 1 || $port > 65535) exit(2);
$temp = 'taphoa_test_v4_' . bin2hex(random_bytes(8));
$dir = sys_get_temp_dir() . DIRECTORY_SEPARATOR . $temp;
$rc = 0;
try {
    $server = new PDO("mysql:host={$host};port={$port};charset=utf8mb4", Env::get('DB_USER', 'root'),
        Env::get('DB_PASS', ''), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    // No IF NOT EXISTS. A collision aborts before cleanup is registered.
    $server->exec("CREATE DATABASE " . $temp . " CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    register_shutdown_function(static function () use ($server, $temp): void {
        try {
            $server->exec("DROP DATABASE " . $temp);
            echo "[PASS] cleanup_test_db\n";
        } catch (Throwable $e) {
            echo "[FAIL] cleanup_test_db " . $temp . "\n";
            exit(1);
        }
    });
    loadDataV4('migrate.php', $temp);
    loadDataV4('seed_demo.php', $temp);
    $pdo = Database::connect($temp);
    if ($pdo->query('SELECT DATABASE()')->fetchColumn() !== $temp || !mkdir($dir, 0700)) throw new RuntimeException('SETUP');
    try {
        compareCacheV4($pdo, $dir);
        checkPosV4($pdo);
    } finally {
        foreach (glob($dir . DIRECTORY_SEPARATOR . '*') ?: [] as $file) unlink($file);
        rmdir($dir);
    }
} catch (Throwable $error) {
    fwrite(STDERR, "[FAIL] " . get_class($error) . " " . basename($error->getFile()) . ":" . $error->getLine()
        . " " . ($error instanceof ApiException ? $error->errorCode : (string)$error->getCode()) . PHP_EOL);
    $rc = 1;
}
exit($rc);
