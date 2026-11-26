<?php
declare(strict_types=1);

/**
 * Worker tiến trình độc lập cho kiểm thử đồng thời PoC-1 / AC15.2.
 * Tham số: php concurrent_worker.php <dbName> <actorId> <orderId> <cashGiven> <startAtMicro>
 */

date_default_timezone_set('Asia/Ho_Chi_Minh');

spl_autoload_register(function (string $class): void {
    $prefix = 'App\\';
    if (!str_starts_with($class, $prefix)) return;
    $rel = substr($class, strlen($prefix));
    $parts = explode('\\', $rel);
    $folder = strtolower(array_shift($parts));
    $file = dirname(__DIR__) . '/src/' . $folder . '/' . implode('/', $parts) . '.php';
    if (is_file($file)) require_once $file;
});

use App\Common\ApiException;
use App\Common\Database;
use App\Common\Env;
use App\Inventory\InventoryService;
use App\Sales\SalesService;

Env::load(dirname(__DIR__, 2) . '/.env');

$dbName    = $argv[1];
$actorId   = (int)$argv[2];
$orderId   = (int)$argv[3];
$cashGiven = (int)$argv[4];
$startAt   = (float)$argv[5];

// Kết nối sẵn trước khi đến mốc đồng bộ hóa
$pdo = Database::connect($dbName);
$inventory = new InventoryService($pdo);
$sales = new SalesService($pdo, $inventory);

// Chờ tới đúng thời điểm xuất phát để các tiến trình tranh chấp đồng thời thật sự
$waitMicro = (int)(($startAt - microtime(true)) * 1_000_000);
if ($waitMicro > 0) {
    usleep($waitMicro);
}

try {
    $res = $sales->payCash($actorId, $orderId, $cashGiven);
    echo json_encode(['ok' => true, 'ref_code' => $res['ref_code']]);
} catch (ApiException $e) {
    echo json_encode(['ok' => false, 'code' => $e->errorCode, 'status' => $e->statusCode, 'message' => $e->getMessage()]);
} catch (Throwable $e) {
    echo json_encode(['ok' => false, 'code' => 'EXCEPTION', 'message' => $e->getMessage()]);
}
