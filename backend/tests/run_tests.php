<?php
declare(strict_types=1);

/**
 * Bộ kiểm thử tự động Unit + Tích hợp MariaDB thật (chạy migration từ CSDL trống)
 * bao phủ toàn bộ Acceptance Criteria Sprint 1 & Sprint 2, PoC-1 (10 luồng đồng thời),
 * đo độ trễ AC15.1 (100 giao dịch), và AC15.5 (fault injection rollback).
 *
 * Cách chạy:
 *   C:\xampp\php\php.exe backend\tests\run_tests.php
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

use App\Audit\AuditService;
use App\Auth\AuthService;
use App\Catalog\CategoryService;
use App\Catalog\CsvImportService;
use App\Catalog\PriceChangeService;
use App\Catalog\SkuService;
use App\Common\ApiException;
use App\Common\Cache;
use App\Common\Database;
use App\Common\Env;
use App\Common\Jwt;
use App\Common\Request;
use App\Inventory\InventoryService;
use App\Inventory\StockAdjustmentService;
use App\Payment\PaymentService;
use App\Payment\SimulatedGatewayAdapter;
use App\Report\AlertAndReportService;
use App\Sales\SalesService;
use App\Shift\ShiftService;
use App\User\UserService;

Env::load(dirname(__DIR__, 2) . '/.env');

$testDb = 'taphoa_pos_test';
$phpExe = PHP_BINARY;

echo "=== KHỞI TẠO CSDL TEST TỪ TRỐNG ({$testDb}) ===\n";
$migrateScript = dirname(__DIR__, 2) . '/database/migrate.php';
$cmd = "\"{$phpExe}\" \"{$migrateScript}\" --fresh --db={$testDb}";
passthru($cmd, $ret);
if ($ret !== 0) {
    fwrite(STDERR, "Migration thất bại!\n");
    exit(1);
}

Cache::flush();

$pdo = Database::connect($testDb);
$audit     = new AuditService($pdo);
$auth      = new AuthService($pdo, $audit);
$users     = new UserService($pdo, $audit);
$categories = new CategoryService($pdo);
$skus      = new SkuService($pdo);
$prices    = new PriceChangeService($pdo, $audit);
$csvImport = new CsvImportService($pdo);
$inventory = new InventoryService($pdo);
$adjusts   = new StockAdjustmentService($pdo, $audit);
$shifts    = new ShiftService($pdo, $audit);
$sales     = new SalesService($pdo, $inventory, $audit);
$gateway   = new SimulatedGatewayAdapter();
$payments  = new PaymentService($pdo, $inventory, $sales, $audit, $gateway);
$reports   = new AlertAndReportService($pdo, $inventory);

$passed = 0;
$failed = 0;
$results = [];

function assertTrue(bool $cond, string $msg): void
{
    if (!$cond) {
        throw new RuntimeException("Assertion failed: {$msg}");
    }
}

function assertEquals($expected, $actual, string $msg = ''): void
{
    if ($expected !== $actual) {
        throw new RuntimeException("Assertion failed ({$msg}): expected " . json_encode($expected) . ", got " . json_encode($actual));
    }
}

function expectApiError(callable $fn, int $status, string $code): ApiException
{
    try {
        $fn();
    } catch (ApiException $e) {
        if ($e->statusCode !== $status || $e->errorCode !== $code) {
            throw new RuntimeException("Expected ApiException({$status}, {$code}), got ({$e->statusCode}, {$e->errorCode}: {$e->getMessage()})");
        }
        return $e;
    }
    throw new RuntimeException("Expected ApiException({$status}, {$code}), but no exception was thrown");
}

function runTest(string $name, callable $fn): void
{
    global $passed, $failed, $results;
    $t0 = microtime(true);
    try {
        $fn();
        $ms = round((microtime(true) - $t0) * 1000, 1);
        echo "  [PASS] {$name} ({$ms} ms)\n";
        $passed++;
        $results[] = ['name' => $name, 'status' => 'PASS', 'ms' => $ms];
    } catch (Throwable $e) {
        echo "  [FAIL] {$name}: {$e->getMessage()}\n";
        $failed++;
        $results[] = ['name' => $name, 'status' => 'FAIL', 'error' => $e->getMessage()];
    }
}

echo "\n=== 1. UNIT TESTS ===\n";

runTest('UNIT_fefoBatchSorting', function () {
    $batches = [
        ['batch_id' => 3, 'expiry_date' => null],
        ['batch_id' => 2, 'expiry_date' => '2026-12-31'],
        ['batch_id' => 1, 'expiry_date' => '2026-11-30'],
    ];
    $sorted = InventoryService::sortBatchesFefo($batches);
    assertEquals([1, 2, 3], array_column($sorted, 'batch_id'), 'FEFO order');
});

runTest('UNIT_cashChangeAndExpectedCash', function () {
    assertEquals(50000, SalesService::calculateChange(150000, 200000));
    assertEquals(3500000, ShiftService::calculateExpectedCash(1000000, 2500000));
});

runTest('UNIT_csvHelpersAndCodeGenerators', function () {
    assertEquals(';', CsvImportService::detectDelimiter('barcode;sku_name;price'));
    assertEquals(',', CsvImportService::detectDelimiter('barcode,sku_name,price'));
    assertEquals(true, CsvImportService::parseBool('có'));
    assertEquals(false, CsvImportService::parseBool('không'));
    assertEquals(null, CsvImportService::parseBool('maybe'));
    assertEquals('NB00000042', SkuService::formatInternalCode(42));
    $ref = SalesService::generateRefCode(17, new DateTimeImmutable('2026-11-21'));
    assertEquals('HD26112100017', $ref);
});

echo "\n=== 2. SPRINT 1: US-01 & US-06 (AUTH, RBAC, USERS) ===\n";

$ownerId = 1;
$cashierId = 0;
$warehouseId = 0;
$cashierToken = '';

runTest('AC6_1_createUserWithCashierRole', function () use ($users, $auth, $ownerId, &$cashierId, &$cashierToken) {
    $u = $users->createUser($ownerId, [
        'username' => 'thungan01',
        'full_name' => 'Trần Thu Ngân',
        'password' => 'Pass@123',
        'roles' => ['CASHIER'],
    ]);
    $cashierId = $u['user_id'];
    assertEquals(['CASHIER'], $u['roles']);
    $login = $auth->login('thungan01', 'Pass@123');
    $cashierToken = $login['token'];
    assertEquals(['CASHIER'], $login['user']['roles']);
});

runTest('AC6_2_duplicateUsernameCaseInsensitive_returns409', function () use ($users, $ownerId) {
    expectApiError(
        fn() => $users->createUser($ownerId, [
            'username' => 'THUNGAN01',
            'full_name' => 'Trùng Tên',
            'password' => 'Pass@123',
            'roles' => ['CASHIER'],
        ]),
        409,
        'DUPLICATE_USERNAME'
    );
});

runTest('AC1_1_and_AC1_2_cashierBlockedOnOwnerApi_andAuditLogged', function () use ($auth, $pdo, $cashierToken) {
    $req = new Request('POST', '/skus', [], [], [Jwt::COOKIE_NAME => $cashierToken]);
    expectApiError(fn() => $auth->requireRoles($req, ['OWNER']), 403, 'FORBIDDEN');
    $cnt = (int)$pdo->query("SELECT COUNT(*) FROM audit_log WHERE action = 'ACCESS_DENIED'")->fetchColumn();
    assertTrue($cnt >= 1, 'ACCESS_DENIED must be logged in audit_log');
});

runTest('AC1_3_wrongPassword_returns401BadCredentials', function () use ($auth) {
    expectApiError(fn() => $auth->login('thungan01', 'WrongPass'), 401, 'BAD_CREDENTIALS');
});

runTest('AC6_3_and_AC1_4_roleChangeTakesImmediateEffectAndUnionWorks', function () use ($users, $auth, $pdo, $ownerId, $cashierId, $cashierToken) {
    // Trước khi đổi quyền: không gọi được API của WAREHOUSE
    $req = new Request('POST', '/goods-receipts', [], [], [Jwt::COOKIE_NAME => $cashierToken]);
    expectApiError(fn() => $auth->requireRoles($req, ['WAREHOUSE']), 403, 'FORBIDDEN');

    // Chủ thêm vai trò WAREHOUSE cho thungan01
    $users->setRoles($ownerId, $cashierId, ['CASHIER', 'WAREHOUSE']);

    // Dùng nguyên token cũ -> có hiệu lực NGAY ở thao tác kế tiếp (AC6.3) & hợp 2 vai trò (AC1.4)
    $u = $auth->requireRoles($req, ['WAREHOUSE']);
    assertEquals(['CASHIER', 'WAREHOUSE'], $u['roles']);
    expectApiError(fn() => $auth->requireRoles($req, ['OWNER']), 403, 'FORBIDDEN');

    $cnt = (int)$pdo->query("SELECT COUNT(*) FROM audit_log WHERE action = 'ROLE_CHANGE' AND entity_id = {$cashierId}")->fetchColumn();
    assertEquals(1, $cnt, 'ROLE_CHANGE logged');
});

runTest('AC6_4_lockAccountBlocksImmediately_andKeepsHistory', function () use ($users, $auth, $ownerId, $cashierId, $cashierToken) {
    $users->updateUser($ownerId, $cashierId, ['status' => 'LOCKED']);
    $req = new Request('GET', '/auth/me', [], [], [Jwt::COOKIE_NAME => $cashierToken]);
    expectApiError(fn() => $auth->authenticate($req), 403, 'ACCOUNT_LOCKED');
    expectApiError(fn() => $auth->login('thungan01', 'Pass@123'), 403, 'ACCOUNT_LOCKED');
    // Mở lại cho các test tiếp theo
    $users->updateUser($ownerId, $cashierId, ['status' => 'ACTIVE']);
    $users->setRoles($ownerId, $cashierId, ['CASHIER']);
});

runTest('AC6_5_resetPasswordInvalidatesOldPassword', function () use ($users, $auth, $ownerId, $cashierId) {
    $res = $users->resetPassword($ownerId, $cashierId);
    expectApiError(fn() => $auth->login('thungan01', 'Pass@123'), 401, 'BAD_CREDENTIALS');
    $login = $auth->login('thungan01', $res['temporary_password']);
    assertEquals($cashierId, $login['user']['user_id']);
});

runTest('AC6_6_cannotLockOrDemoteLastOwner', function () use ($users, $ownerId) {
    expectApiError(fn() => $users->updateUser($ownerId, $ownerId, ['status' => 'LOCKED']), 409, 'LAST_OWNER');
    expectApiError(fn() => $users->setRoles($ownerId, $ownerId, ['CASHIER']), 409, 'LAST_OWNER');
});

runTest('BR10_auditLogAppendOnlyTriggerForbidsUpdateAndDelete', function () use ($pdo) {
    $updFailed = false;
    try {
        $pdo->exec("UPDATE audit_log SET reason = 'tampered' LIMIT 1");
    } catch (PDOException $e) {
        $updFailed = true;
    }
    assertTrue($updFailed, 'UPDATE on audit_log must be blocked by trigger');

    $delFailed = false;
    try {
        $pdo->exec("DELETE FROM audit_log LIMIT 1");
    } catch (PDOException $e) {
        $delFailed = true;
    }
    assertTrue($delFailed, 'DELETE on audit_log must be blocked by trigger');
});

echo "\n=== 3. SPRINT 1: US-02, US-03, US-14 (CATALOG, CSV, GOODS RECEIPT) ===\n";

$skuFefoId = 0;
$skuNoExpId = 0;
$skuDiscId = 0;

runTest('AC2_1_createSkuAndFindByCode', function () use ($skus, &$skuFefoId) {
    $s = $skus->create([
        'sku_name' => 'Sữa tươi 1L',
        'barcode' => '8934673100053', // cũng dùng để kiểm tra AC3.3 trùng DB trong CSV
        'unit' => 'hộp',
        'price' => 30000,
        'category_id' => 3,
        'has_expiry' => true,
        'min_stock' => 10,
    ]);
    $skuFefoId = $s['sku_id'];
    $found = $skus->findByCode('8934673100053');
    assertEquals($skuFefoId, $found['sku_id']);
});

runTest('AC2_2_duplicateBarcodeRejected', function () use ($skus) {
    expectApiError(
        fn() => $skus->create([
            'sku_name' => 'Trùng mã',
            'barcode' => '8934673100053',
            'unit' => 'hộp',
            'price' => 10000,
            'category_id' => 3,
            'has_expiry' => false,
        ]),
        409,
        'DUPLICATE_BARCODE'
    );
});

runTest('AC2_3_noBarcodeAssignsInternalCode', function () use ($skus, &$skuNoExpId) {
    $s = $skus->create([
        'sku_name' => 'Rau muống bó',
        'barcode' => '',
        'unit' => 'bó',
        'price' => 8000,
        'category_id' => 8,
        'has_expiry' => false,
    ]);
    $skuNoExpId = $s['sku_id'];
    assertEquals(null, $s['barcode']);
    assertTrue(str_starts_with($s['internal_code'], 'NB'), 'internal_code starts with NB');
    $found = $skus->findByCode($s['internal_code']);
    assertEquals($skuNoExpId, $found['sku_id']);
});

runTest('AC2_4_discontinueSku', function () use ($skus, &$skuDiscId) {
    $s = $skus->create([
        'sku_name' => 'Bánh cũ ngừng bán',
        'barcode' => '8939999000011',
        'unit' => 'hộp',
        'price' => 45000,
        'category_id' => 5,
        'has_expiry' => false,
    ]);
    $skuDiscId = $s['sku_id'];
    $upd = $skus->update($skuDiscId, ['status' => 'DISCONTINUED']);
    assertEquals('DISCONTINUED', $upd['status']);
});

runTest('AC3_1_and_AC3_3_csvImport300Rows_5Errors_saves295Valid', function () use ($csvImport, $pdo) {
    $csvContent = file_get_contents(dirname(__DIR__, 2) . '/sample-data/skus_300.csv');
    $preview = $csvImport->previewFromContent($csvContent);
    assertEquals(300, $preview['total_rows'], 'total rows');
    assertEquals(295, $preview['valid_count'], 'valid rows');
    assertEquals(5, $preview['error_count'], 'error rows');

    $beforeCount = (int)$pdo->query("SELECT COUNT(*) FROM sku")->fetchColumn();
    $res = $csvImport->confirm($preview['import_id']);
    assertEquals(295, $res['saved_count']);
    assertEquals(5, $res['skipped_count']);
    $afterCount = (int)$pdo->query("SELECT COUNT(*) FROM sku")->fetchColumn();
    assertEquals($beforeCount + 295, $afterCount);
});

runTest('AC3_2_csvBrokenHeaderRejected', function () use ($csvImport) {
    $broken = file_get_contents(dirname(__DIR__, 2) . '/sample-data/skus_broken_header.csv');
    $e = expectApiError(fn() => $csvImport->previewFromContent($broken), 400, 'CSV_MISSING_COLUMN');
    assertTrue(in_array('price', $e->details['missing_columns'] ?? [], true), 'missing price listed');
});

runTest('AC14_1_goodsReceiptConfirmIncreasesStockAndCreatesBatch', function () use ($inventory, $users, $ownerId, $skuFefoId, &$warehouseId) {
    $w = $users->createUser($ownerId, [
        'username' => 'kho01',
        'full_name' => 'Lê Văn Kho',
        'password' => 'Kho@123',
        'roles' => ['WAREHOUSE'],
    ]);
    $warehouseId = $w['user_id'];

    $expA = (new DateTimeImmutable('today'))->modify('+15 days')->format('Y-m-d');
    $draft = $inventory->createReceipt($warehouseId, [
        'delivery_note_no' => 'PG-001',
        'lines' => [
            ['sku_id' => $skuFefoId, 'quantity' => 100, 'expiry_date' => $expA],
        ],
    ]);
    assertEquals(0, $inventory->getAvailableQty($skuFefoId), 'DRAFT must not increase stock');

    $inventory->confirmReceipt($warehouseId, $draft['receipt_id']);
    assertEquals(100, $inventory->getAvailableQty($skuFefoId), 'CONFIRMED increases stock by 100');
});

runTest('AC14_2_missingExpiryOnExpirySku_returns400', function () use ($inventory, $warehouseId, $skuFefoId) {
    expectApiError(
        fn() => $inventory->createReceipt($warehouseId, [
            'delivery_note_no' => 'PG-002',
            'lines' => [['sku_id' => $skuFefoId, 'quantity' => 10, 'expiry_date' => null]],
        ]),
        400,
        'MISSING_EXPIRY'
    );
});

runTest('AC14_3_expiredDateRejectedWith409', function () use ($inventory, $warehouseId, $skuFefoId) {
    $today = (new DateTimeImmutable('today'))->format('Y-m-d');
    expectApiError(
        fn() => $inventory->createReceipt($warehouseId, [
            'delivery_note_no' => 'PG-003',
            'lines' => [['sku_id' => $skuFefoId, 'quantity' => 10, 'expiry_date' => $today]],
        ]),
        409,
        'EXPIRED_STOCK'
    );
});

runTest('AC14_4_duplicateDeliveryNoteNoRejected', function () use ($inventory, $warehouseId, $skuFefoId) {
    $exp = (new DateTimeImmutable('today'))->modify('+60 days')->format('Y-m-d');
    expectApiError(
        fn() => $inventory->createReceipt($warehouseId, [
            'delivery_note_no' => 'PG-001',
            'lines' => [['sku_id' => $skuFefoId, 'quantity' => 5, 'expiry_date' => $exp]],
        ]),
        409,
        'DUPLICATE_DELIVERY_NOTE'
    );
});

runTest('AC14_5_unknownSkuRejected', function () use ($inventory, $warehouseId) {
    expectApiError(
        fn() => $inventory->createReceipt($warehouseId, [
            'delivery_note_no' => 'PG-004',
            'lines' => [['sku_id' => 999999, 'quantity' => 5]],
        ]),
        404,
        'BARCODE_NOT_FOUND'
    );
});

runTest('AC14_6_noExpirySkuDoesNotRequireExpiryAndMergesSingleBatch', function () use ($inventory, $pdo, $warehouseId, $skuNoExpId) {
    $r1 = $inventory->createReceipt($warehouseId, [
        'delivery_note_no' => 'PG-NOEXP-1',
        'lines' => [['sku_id' => $skuNoExpId, 'quantity' => 20]],
    ]);
    $inventory->confirmReceipt($warehouseId, $r1['receipt_id']);

    $r2 = $inventory->createReceipt($warehouseId, [
        'delivery_note_no' => 'PG-NOEXP-2',
        'lines' => [['sku_id' => $skuNoExpId, 'quantity' => 10]],
    ]);
    $inventory->confirmReceipt($warehouseId, $r2['receipt_id']);

    assertEquals(30, $inventory->getAvailableQty($skuNoExpId));
    $batchCount = (int)$pdo->query("SELECT COUNT(*) FROM batch WHERE sku_id = {$skuNoExpId}")->fetchColumn();
    assertEquals(1, $batchCount, 'No-expiry SKU merges into single batch');
});

echo "\n=== 4. SPRINT 2: US-09, US-07, US-08, US-15 (SHIFT, POS, CASH, FEFO, CONCURRENCY) ===\n";

$shiftId = 0;

runTest('AC9_1_createOrderWithoutOpenShiftRejected', function () use ($sales, $cashierId) {
    expectApiError(fn() => $sales->createOrder($cashierId), 409, 'SHIFT_NOT_OPEN');
});

runTest('AC9_2_openShiftAndAllowOrderCreation', function () use ($shifts, $sales, $cashierId, &$shiftId) {
    $s = $shifts->openShift($cashierId, 1000000);
    $shiftId = $s['shift_id'];
    assertEquals('OPEN', $s['status']);
    $o = $sales->createOrder($cashierId);
    assertEquals('DRAFT', $o['status']);
});

runTest('AC7_1_to_AC7_5_posCartScanIncrementDeleteDiscontinuedAndOutOfStock', function () use ($sales, $skus, $inventory, $warehouseId, $cashierId, $skuFefoId, $skuNoExpId, $skuDiscId) {
    // Tạo SKU tồn đúng 2 để test AC7.5
    $skuLim = $skus->create([
        'sku_name' => 'SKU tồn 2',
        'barcode' => '8939999000028',
        'unit' => 'cái',
        'price' => 50000,
        'category_id' => 7,
        'has_expiry' => false,
    ]);
    $r = $inventory->createReceipt($warehouseId, [
        'delivery_note_no' => 'PG-LIM2',
        'lines' => [['sku_id' => $skuLim['sku_id'], 'quantity' => 2]],
    ]);
    $inventory->confirmReceipt($warehouseId, $r['receipt_id']);

    $o = $sales->createOrder($cashierId);
    $oid = $o['order_id'];

    // AC7.1: quét mã hợp lệ + quét lại cộng dồn
    $o = $sales->addItem($oid, ['code' => '8934673100053', 'quantity' => 1]);
    assertEquals(30000, $o['total_amount']);
    $o = $sales->addItem($oid, ['code' => '8934673100053', 'quantity' => 1]);
    assertEquals(60000, $o['total_amount']);
    assertEquals(2, $o['items'][0]['quantity']);

    // AC7.2: mã không tồn tại
    expectApiError(fn() => $sales->addItem($oid, ['code' => '0000000000000', 'quantity' => 1]), 404, 'BARCODE_NOT_FOUND');

    // AC7.4: SKU ngừng bán
    expectApiError(fn() => $sales->addItem($oid, ['sku_id' => $skuDiscId, 'quantity' => 1]), 409, 'ITEM_DISCONTINUED');

    // AC7.5: vượt tồn khả dụng (tồn 2, thêm 3 bị chặn)
    $o = $sales->addItem($oid, ['sku_id' => $skuLim['sku_id'], 'quantity' => 2]);
    expectApiError(fn() => $sales->addItem($oid, ['sku_id' => $skuLim['sku_id'], 'quantity' => 1]), 409, 'OUT_OF_STOCK');

    // AC7.3: thêm dòng thứ 3 rồi xóa 1 dòng -> tổng tính lại ngay
    $o = $sales->addItem($oid, ['sku_id' => $skuNoExpId, 'quantity' => 1]);
    assertEquals(168000, $o['total_amount']); // 60k + 100k + 8k
    $itemToDelete = $o['items'][2]['order_item_id'];
    $o = $sales->deleteItem($oid, $itemToDelete);
    assertEquals(160000, $o['total_amount']);
    $sales->cancelOrder($oid);
});

runTest('AC8_1_AC8_2_AC8_3_cashPaymentAndUniqueRefCodes', function () use ($sales, $cashierId, $skuFefoId) {
    $o1 = $sales->createOrder($cashierId);
    $sales->addItem($o1['order_id'], ['sku_id' => $skuFefoId, 'quantity' => 5]); // 5 * 30.000 = 150.000đ

    // AC8.2: khách đưa thiếu 100.000đ
    expectApiError(fn() => $sales->payCash($cashierId, $o1['order_id'], 100000), 409, 'CASH_INSUFFICIENT');

    // AC8.1: khách đưa 200.000đ -> tiền thối 50.000đ, PAID
    $paid1 = $sales->payCash($cashierId, $o1['order_id'], 200000);
    assertEquals('PAID', $paid1['status']);
    assertEquals(50000, $paid1['change_amount']);

    // AC8.3: đơn thứ hai có ref_code khác
    $o2 = $sales->createOrder($cashierId);
    $sales->addItem($o2['order_id'], ['sku_id' => $skuFefoId, 'quantity' => 1]);
    $paid2 = $sales->payCash($cashierId, $o2['order_id'], 30000);
    assertTrue($paid1['ref_code'] !== $paid2['ref_code'], 'ref_code must be unique');
});

runTest('AC15_3_fefoDeductsEarliestExpiryFirstAndSpansMultipleBatches', function () use ($skus, $inventory, $sales, $pdo, $warehouseId, $cashierId) {
    $sku = $skus->create([
        'sku_name' => 'Sữa FEFO Test',
        'barcode' => '8939999000035',
        'unit' => 'hộp',
        'price' => 20000,
        'category_id' => 3,
        'has_expiry' => true,
    ]);
    $expA = (new DateTimeImmutable('today'))->modify('+10 days')->format('Y-m-d');
    $expB = (new DateTimeImmutable('today'))->modify('+40 days')->format('Y-m-d');

    $rA = $inventory->createReceipt($warehouseId, [
        'delivery_note_no' => 'PG-FEFO-A',
        'lines' => [['sku_id' => $sku['sku_id'], 'quantity' => 3, 'expiry_date' => $expA]],
    ]);
    $inventory->confirmReceipt($warehouseId, $rA['receipt_id']);

    $rB = $inventory->createReceipt($warehouseId, [
        'delivery_note_no' => 'PG-FEFO-B',
        'lines' => [['sku_id' => $sku['sku_id'], 'quantity' => 5, 'expiry_date' => $expB]],
    ]);
    $inventory->confirmReceipt($warehouseId, $rB['receipt_id']);

    // Bán 1 -> trừ đợt A trước (A còn 2, B còn 5)
    $o1 = $sales->createOrder($cashierId);
    $sales->addItem($o1['order_id'], ['sku_id' => $sku['sku_id'], 'quantity' => 1]);
    $sales->payCash($cashierId, $o1['order_id'], 20000);

    $batches = $pdo->query("SELECT expiry_date, qty_on_hand FROM batch WHERE sku_id = {$sku['sku_id']} ORDER BY expiry_date ASC")->fetchAll();
    assertEquals(2, (int)$batches[0]['qty_on_hand'], 'Batch A reduced to 2');
    assertEquals(5, (int)$batches[1]['qty_on_hand'], 'Batch B untouched');

    // Bán 4 (vượt tồn A = 2) -> trừ hết A (còn 0), trừ tiếp 2 từ B (còn 3) và tạo 2 dòng STOCK_MOVEMENT
    $o2 = $sales->createOrder($cashierId);
    $o2 = $sales->addItem($o2['order_id'], ['sku_id' => $sku['sku_id'], 'quantity' => 4]);
    $orderItemId = $o2['items'][0]['order_item_id'];
    $sales->payCash($cashierId, $o2['order_id'], 100000);

    $batches2 = $pdo->query("SELECT expiry_date, qty_on_hand FROM batch WHERE sku_id = {$sku['sku_id']} ORDER BY expiry_date ASC")->fetchAll();
    assertEquals(0, (int)$batches2[0]['qty_on_hand'], 'Batch A now 0');
    assertEquals(3, (int)$batches2[1]['qty_on_hand'], 'Batch B now 3');

    $movCount = (int)$pdo->query("SELECT COUNT(*) FROM stock_movement WHERE order_item_id = {$orderItemId} AND movement_type = 'SALE'")->fetchColumn();
    assertEquals(2, $movCount, '2 STOCK_MOVEMENT rows created for spanning 2 batches');
});

runTest('AC15_4_expiredStockOnlyCannotBeSold', function () use ($skus, $sales, $pdo, $cashierId) {
    $sku = $skus->create([
        'sku_name' => 'Sữa đã hết hạn',
        'barcode' => '8939999000042',
        'unit' => 'hộp',
        'price' => 15000,
        'category_id' => 3,
        'has_expiry' => true,
    ]);
    $expired = (new DateTimeImmutable('today'))->modify('-3 days')->format('Y-m-d');
    $pdo->prepare("INSERT INTO batch (sku_id, expiry_date, qty_on_hand) VALUES (?, ?, 10)")
        ->execute([$sku['sku_id'], $expired]);

    $o = $sales->createOrder($cashierId);
    expectApiError(
        fn() => $sales->addItem($o['order_id'], ['sku_id' => $sku['sku_id'], 'quantity' => 1]),
        409,
        'EXPIRED_STOCK'
    );
    $sales->cancelOrder($o['order_id']);
});

runTest('AC15_5_faultBetweenPaymentAndStockDeductionRollsBackAtomically', function () use ($skus, $inventory, $sales, $pdo, $warehouseId, $cashierId) {
    $sku = $skus->create([
        'sku_name' => 'SKU Rollback Test',
        'barcode' => '8939999000059',
        'unit' => 'cái',
        'price' => 25000,
        'category_id' => 7,
        'has_expiry' => false,
    ]);
    $r = $inventory->createReceipt($warehouseId, [
        'delivery_note_no' => 'PG-ROLLBACK',
        'lines' => [['sku_id' => $sku['sku_id'], 'quantity' => 5]],
    ]);
    $inventory->confirmReceipt($warehouseId, $r['receipt_id']);

    $o = $sales->createOrder($cashierId);
    $sales->addItem($o['order_id'], ['sku_id' => $sku['sku_id'], 'quantity' => 2]);

    $threw = false;
    try {
        $sales->payCash($cashierId, $o['order_id'], 50000, function () {
            throw new RuntimeException('Simulated crash between PAYMENT and BATCH deduction');
        });
    } catch (RuntimeException $e) {
        $threw = true;
    }
    assertTrue($threw, 'Fault must abort transaction');

    // Kiểm tra quay lui hoàn toàn: đơn vẫn DRAFT, 0 dòng payment, tồn vẫn = 5
    $afterOrder = $sales->getOrder($o['order_id']);
    assertEquals('DRAFT', $afterOrder['status'], 'Order reverted to DRAFT');
    $payCnt = (int)$pdo->query("SELECT COUNT(*) FROM payment WHERE order_id = {$o['order_id']}")->fetchColumn();
    assertEquals(0, $payCnt, 'Payment rolled back');
    assertEquals(5, $inventory->getAvailableQty($sku['sku_id']), 'Stock unchanged at 5');
    $sales->cancelOrder($o['order_id']);
});

runTest('AC15_2_PoC1_concurrent10ProcessesOnLastUnit_onlyOneSucceeds', function () use ($skus, $inventory, $sales, $pdo, $warehouseId, $cashierId, $testDb, $phpExe) {
    $sku = $skus->create([
        'sku_name' => 'SKU Tồn 1 (PoC-1)',
        'barcode' => '8939999000066',
        'unit' => 'lon',
        'price' => 10000,
        'category_id' => 2,
        'has_expiry' => false,
    ]);
    $r = $inventory->createReceipt($warehouseId, [
        'delivery_note_no' => 'PG-POC1',
        'lines' => [['sku_id' => $sku['sku_id'], 'quantity' => 1]],
    ]);
    $inventory->confirmReceipt($warehouseId, $r['receipt_id']);

    // Chuẩn bị 10 đơn nháp cùng chứa 1 đơn vị của SKU tồn = 1
    $orderIds = [];
    for ($i = 0; $i < 10; $i++) {
        $o = $sales->createOrder($cashierId);
        $sales->addItem($o['order_id'], ['sku_id' => $sku['sku_id'], 'quantity' => 1]);
        $orderIds[] = $o['order_id'];
    }

    $worker = __DIR__ . '/concurrent_worker.php';
    $startAt = microtime(true) + 0.6;
    $procs = [];
    $pipesList = [];

    foreach ($orderIds as $oid) {
        $cmd = "\"{$phpExe}\" \"{$worker}\" {$testDb} {$cashierId} {$oid} 10000 {$startAt}";
        $proc = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        $procs[] = $proc;
        $pipesList[] = $pipes;
    }

    $successCount = 0;
    $outOfStockCount = 0;
    foreach ($procs as $idx => $proc) {
        $out = stream_get_contents($pipesList[$idx][1]);
        fclose($pipesList[$idx][1]);
        fclose($pipesList[$idx][2]);
        proc_close($proc);
        $res = json_decode((string)$out, true);
        if (!empty($res['ok'])) {
            $successCount++;
        } elseif (($res['code'] ?? '') === 'OUT_OF_STOCK') {
            $outOfStockCount++;
        } else {
            throw new RuntimeException("Unexpected worker result: {$out}");
        }
    }

    assertEquals(1, $successCount, 'Exactly 1 concurrent checkout must succeed');
    assertEquals(9, $outOfStockCount, 'Exactly 9 must fail with OUT_OF_STOCK');
    assertEquals(0, $inventory->getAvailableQty($sku['sku_id']), 'Final stock must be 0');

    $saleMovs = (int)$pdo->query("
        SELECT COUNT(*) FROM stock_movement sm
        JOIN batch b ON b.batch_id = sm.batch_id
        WHERE b.sku_id = {$sku['sku_id']} AND sm.movement_type = 'SALE'
    ")->fetchColumn();
    assertEquals(1, $saleMovs, 'Exactly 1 SALE stock_movement row');
});

runTest('AC15_1_latency100Transactions_95PercentUnder3Seconds', function () use ($skus, $inventory, $sales, $warehouseId, $cashierId) {
    $sku = $skus->create([
        'sku_name' => 'SKU Đo Độ Trễ 100 GD',
        'barcode' => '8939999000073',
        'unit' => 'gói',
        'price' => 5000,
        'category_id' => 1,
        'has_expiry' => false,
    ]);
    $r = $inventory->createReceipt($warehouseId, [
        'delivery_note_no' => 'PG-LATENCY-100',
        'lines' => [['sku_id' => $sku['sku_id'], 'quantity' => 100]],
    ]);
    $inventory->confirmReceipt($warehouseId, $r['receipt_id']);

    $latenciesMs = [];
    $under3s = 0;
    for ($i = 1; $i <= 100; $i++) {
        $o = $sales->createOrder($cashierId);
        $sales->addItem($o['order_id'], ['sku_id' => $sku['sku_id'], 'quantity' => 1]);
        $t0 = microtime(true);
        $sales->payCash($cashierId, $o['order_id'], 5000);
        $avail = $inventory->getAvailableQty($sku['sku_id']);
        $elapsedMs = (microtime(true) - $t0) * 1000;
        assertEquals(100 - $i, $avail, "Stock after txn #{$i}");
        $latenciesMs[] = $elapsedMs;
        if ($elapsedMs <= 3000) $under3s++;
    }
    sort($latenciesMs);
    $p95 = round($latenciesMs[94], 2);
    $max = round($latenciesMs[99], 2);
    $avg = round(array_sum($latenciesMs) / count($latenciesMs), 2);
    echo "    -> AC15.1 metric (100 txns): {$under3s}/100 <= 3000ms | avg={$avg}ms | p95={$p95}ms | max={$max}ms\n";
    assertTrue($under3s >= 95, 'At least 95% must update stock within 3s');
});

runTest('AC9_3_and_AC9_4_closeShiftWithinThresholdLocksAutomatically', function () use ($shifts, $cashierId, $shiftId) {
    $curr = $shifts->getCurrentShift($cashierId);
    $expected = $curr['expected_cash_so_far'];
    // Lệch thiếu 20.000đ (<= ngưỡng 50.000đ) -> CLOSED ngay
    $closed = $shifts->closeShift($cashierId, $shiftId, $expected - 20000);
    assertEquals('CLOSED', $closed['status']);
    assertEquals(-20000, $closed['variance']);
});

runTest('AC9_5_closeShiftOverThresholdRequiresOwnerApprovalAndLogsAudit', function () use ($shifts, $pdo, $cashierId, $ownerId) {
    $s2 = $shifts->openShift($cashierId, 1000000);
    // Thực đếm thiếu 120.000đ (> ngưỡng 50.000đ) -> PENDING_APPROVAL
    $pending = $shifts->closeShift($cashierId, $s2['shift_id'], 880000);
    assertEquals('PENDING_APPROVAL', $pending['status']);
    assertEquals(-120000, $pending['variance']);

    $listPending = $shifts->listShifts('PENDING_APPROVAL');
    assertTrue($listPending['total'] >= 1, 'Pending shift appears in GET /shifts?status=PENDING_APPROVAL');

    // Chủ xác nhận -> CLOSED + ghi AUDIT_LOG SHIFT_APPROVE
    $approved = $shifts->approveShift($ownerId, $s2['shift_id'], 'Đã đối chiếu biên bản');
    assertEquals('CLOSED', $approved['status']);
    assertEquals($ownerId, $approved['approved_by']);

    $logCnt = (int)$pdo->query("SELECT COUNT(*) FROM audit_log WHERE action = 'SHIFT_APPROVE' AND entity_id = {$s2['shift_id']}")->fetchColumn();
    assertEquals(1, $logCnt, 'SHIFT_APPROVE logged in audit_log');
});

echo "\n=== 5. SPRINT 3: US-10, US-11, US-12 (QR ĐỘNG, WEBHOOK PoC-2, NGOẠI LỆ) ===\n";

$s3Shift = $shifts->openShift($cashierId, 1000000);

runTest('US10_createQrReservesLastUnit_blocksCash_cancelReleasesStock', function () use ($skus, $inventory, $sales, $payments, $warehouseId, $cashierId) {
    $sku = $skus->create([
        'sku_name' => 'SKU QR Reserve 1',
        'barcode' => '8939999000103',
        'unit' => 'chai',
        'price' => 20000,
        'category_id' => 2,
        'has_expiry' => false,
    ]);
    $r = $inventory->createReceipt($warehouseId, [
        'delivery_note_no' => 'PG-QR-RES1',
        'lines' => [['sku_id' => $sku['sku_id'], 'quantity' => 1]],
    ]);
    $inventory->confirmReceipt($warehouseId, $r['receipt_id']);

    $oA = $sales->createOrder($cashierId);
    $sales->addItem($oA['order_id'], ['sku_id' => $sku['sku_id'], 'quantity' => 1]);
    $qr = $payments->createQrPayment($cashierId, $oA['order_id']);
    assertEquals('AWAITING_QR', $qr['order_status']);
    assertEquals(0, $inventory->getAvailableQty($sku['sku_id']), 'Available must be 0 while QR holds last unit');

    // Đơn B cố thêm/mua khi QR đang giữ -> OUT_OF_STOCK
    $oB = $sales->createOrder($cashierId);
    expectApiError(fn() => $sales->addItem($oB['order_id'], ['sku_id' => $sku['sku_id'], 'quantity' => 1]), 409, 'OUT_OF_STOCK');

    // Hủy QR -> nhả tồn về 1, đơn A quay về DRAFT
    $afterCancel = $payments->cancelQrPayment($cashierId, $qr['payment_id']);
    assertEquals('DRAFT', $afterCancel['status']);
    assertEquals(1, $inventory->getAvailableQty($sku['sku_id']), 'Stock released back to 1');
    $sales->cancelOrder($oA['order_id']);
    $sales->cancelOrder($oB['order_id']);
});

runTest('US11_PoC2_invalidSignature401_validWebhookFefo_andDuplicateIdempotent', function () use ($skus, $inventory, $sales, $payments, $gateway, $pdo, $warehouseId, $cashierId) {
    $sku = $skus->create([
        'sku_name' => 'SKU Webhook FEFO',
        'barcode' => '8939999000110',
        'unit' => 'hộp',
        'price' => 35000,
        'category_id' => 3,
        'has_expiry' => true,
    ]);
    $expA = (new DateTimeImmutable('today'))->modify('+8 days')->format('Y-m-d');
    $expB = (new DateTimeImmutable('today'))->modify('+35 days')->format('Y-m-d');
    $r1 = $inventory->createReceipt($warehouseId, [
        'delivery_note_no' => 'PG-WH-1',
        'lines' => [
            ['sku_id' => $sku['sku_id'], 'quantity' => 2, 'expiry_date' => $expA],
            ['sku_id' => $sku['sku_id'], 'quantity' => 5, 'expiry_date' => $expB],
        ],
    ]);
    $inventory->confirmReceipt($warehouseId, $r1['receipt_id']);

    $o = $sales->createOrder($cashierId);
    $sales->addItem($o['order_id'], ['sku_id' => $sku['sku_id'], 'quantity' => 1]);
    $qr = $payments->createQrPayment($cashierId, $o['order_id']);

    $payload = json_encode(['bank_txn_id' => 'FT_POC2_VALID_001', 'order_ref' => $qr['ref_code'], 'amount' => 35000]);

    // 1. Sai chữ ký -> 401 INVALID_SIGNATURE + ghi AUDIT_LOG, KHÔNG lưu WEBHOOK_EVENT
    expectApiError(fn() => $payments->handleWebhook($payload, 'wrong_hmac'), 401, 'INVALID_SIGNATURE');
    $weCnt = (int)$pdo->query("SELECT COUNT(*) FROM webhook_event WHERE bank_txn_id = 'FT_POC2_VALID_001'")->fetchColumn();
    assertEquals(0, $weCnt, 'Forged webhook must not be saved to webhook_event');

    // 2. Chữ ký đúng -> đóng đơn PAID, trừ đợt A trước, độ trễ <= 3s
    $sig = $gateway->signPayload($payload);
    $t0 = microtime(true);
    $res1 = $payments->handleWebhook($payload, $sig);
    $elapsedMs = round((microtime(true) - $t0) * 1000, 2);
    assertEquals('MATCHED', $res1['status']);
    assertTrue($elapsedMs <= 3000, "Webhook processing {$elapsedMs}ms <= 3000ms");

    $orderAfter = $sales->getOrder($o['order_id']);
    assertEquals('PAID', $orderAfter['status']);
    assertEquals(6, $inventory->getAvailableQty($sku['sku_id']));

    // 3. Gửi lặp cùng bank_txn_id -> DUPLICATE_IGNORED, tồn KHÔNG bị trừ lần 2
    $res2 = $payments->handleWebhook($payload, $sig);
    assertEquals('DUPLICATE_IGNORED', $res2['status']);
    assertEquals(6, $inventory->getAvailableQty($sku['sku_id']), 'Duplicate webhook must not deduct twice');
});

runTest('US12_PoC2_amountMismatchPendingReview_andOwnerCancelReleasesStock', function () use ($skus, $inventory, $sales, $payments, $gateway, $warehouseId, $cashierId, $ownerId) {
    $sku = $skus->create([
        'sku_name' => 'SKU Mismatch Test',
        'barcode' => '8939999000127',
        'unit' => 'cái',
        'price' => 50000,
        'category_id' => 7,
        'has_expiry' => false,
    ]);
    $r = $inventory->createReceipt($warehouseId, [
        'delivery_note_no' => 'PG-MM-1',
        'lines' => [['sku_id' => $sku['sku_id'], 'quantity' => 2]],
    ]);
    $inventory->confirmReceipt($warehouseId, $r['receipt_id']);

    $o = $sales->createOrder($cashierId);
    $sales->addItem($o['order_id'], ['sku_id' => $sku['sku_id'], 'quantity' => 2]); // 100.000đ
    $qr = $payments->createQrPayment($cashierId, $o['order_id']);

    // Khách chuyển thiếu 90.000đ
    $payload = json_encode(['bank_txn_id' => 'FT_POC2_MISMATCH_001', 'order_ref' => $qr['ref_code'], 'amount' => 90000]);
    $res = $payments->handleWebhook($payload, $gateway->signPayload($payload));
    assertEquals('AMOUNT_MISMATCH', $res['status']);

    $oAfter = $sales->getOrder($o['order_id']);
    assertEquals('PENDING_REVIEW', $oAfter['status']);
    assertEquals(0, $inventory->getAvailableQty($sku['sku_id']), 'PENDING_REVIEW must keep holding stock');

    // Thu ngân không được hủy đơn PENDING_REVIEW (403)
    expectApiError(fn() => $sales->cancelOrder($o['order_id'], $cashierId, false), 403, 'FORBIDDEN');

    // Chủ cửa hàng hủy đơn -> nhả tồn về 2
    $cancelled = $sales->cancelOrder($o['order_id'], $ownerId, true, 'Khách chuyển thiếu, hoàn tiền ngoài');
    assertEquals('CANCELLED', $cancelled['status']);
    assertEquals(2, $inventory->getAvailableQty($sku['sku_id']), 'Cancelling PENDING_REVIEW releases stock');
});

runTest('US12_PoC2_lateWebhookAfterExpiry_recordedAsLate_andOwnerResolves', function () use ($inventory, $sales, $payments, $gateway, $pdo, $cashierId, $ownerId, $skuNoExpId) {
    $o = $sales->createOrder($cashierId);
    $sales->addItem($o['order_id'], ['sku_id' => $skuNoExpId, 'quantity' => 1]);
    $qr = $payments->createQrPayment($cashierId, $o['order_id']);

    // Đẩy expires_at về quá khứ để mô phỏng quá 5 phút
    $pdo->prepare("UPDATE qr_payment SET expires_at = DATE_SUB(CURRENT_TIMESTAMP(3), INTERVAL 2 MINUTE) WHERE payment_id = ?")
        ->execute([$qr['payment_id']]);

    $stockBefore = $inventory->getAvailableQty($skuNoExpId);
    $payload = json_encode(['bank_txn_id' => 'FT_POC2_LATE_001', 'order_ref' => $qr['ref_code'], 'amount' => $qr['amount']]);
    $res = $payments->handleWebhook($payload, $gateway->signPayload($payload));
    assertEquals('LATE', $res['status']);
    assertEquals($stockBefore, $inventory->getAvailableQty($skuNoExpId), 'Late webhook must NOT deduct stock');

    $resolved = $payments->resolveWebhookEvent($ownerId, $res['event_id'], 'Đã hoàn tiền cho khách');
    assertTrue($resolved['resolved'], 'Owner resolved late webhook event');
});

echo "\n=== 6. SPRINT 4 & 5: US-13, US-04, US-05, US-16, US-17, US-18, US-19, US-20, US-21, US-22 ===\n";

runTest('US13_manualConfirmQrDeductsStockAndLogsAudit', function () use ($inventory, $sales, $payments, $pdo, $cashierId, $ownerId, $skuNoExpId) {
    $before = $inventory->getAvailableQty($skuNoExpId);
    $o = $sales->createOrder($cashierId);
    $sales->addItem($o['order_id'], ['sku_id' => $skuNoExpId, 'quantity' => 2]);
    $qr = $payments->createQrPayment($cashierId, $o['order_id']);

    $paid = $payments->manualConfirm($ownerId, $qr['payment_id'], 'FT_MANUAL_001', 'Đã kiểm tra sao kê');
    assertEquals('PAID', $paid['status']);
    assertEquals($before - 2, $inventory->getAvailableQty($skuNoExpId));
    $cnt = (int)$pdo->query("SELECT COUNT(*) FROM audit_log WHERE action = 'QR_MANUAL_CONFIRM' AND entity_id = {$o['order_id']}")->fetchColumn();
    assertEquals(1, $cnt, 'QR_MANUAL_CONFIRM logged');
});

runTest('US04_US05_and_G5_changePrice20Skus_oldOrderKeepsPrice_labelReprintAndConfirm', function () use ($skus, $prices, $sales, $pdo, $ownerId, $cashierId, $warehouseId, $skuNoExpId) {
    // Tạo đơn nháp trước khi đổi giá (BR-06: đơn đã tạo phải giữ giá cũ)
    $oldPrice = $skus->getById($skuNoExpId)['price'];
    $o = $sales->createOrder($cashierId);
    $sales->addItem($o['order_id'], ['sku_id' => $skuNoExpId, 'quantity' => 1]);

    // Đổi giá 20 SKU mẫu (mục tiêu G5)
    $sampleIds = $pdo->query("SELECT sku_id, price FROM sku WHERE status = 'ACTIVE' ORDER BY sku_id ASC LIMIT 20")->fetchAll();
    assertEquals(20, count($sampleIds), 'At least 20 active SKUs');
    $pcIds = [];
    foreach ($sampleIds as $row) {
        $pc = $prices->changePrice($ownerId, (int)$row['sku_id'], (int)$row['price'] + 1000, 'Kiểm thử G5');
        $pcIds[] = $pc['price_change_id'];
    }

    // Đơn đã tạo giữ nguyên giá cũ
    $orderCheck = $sales->getOrder($o['order_id']);
    assertEquals($oldPrice, $orderCheck['items'][0]['unit_price'], 'Existing order keeps old unit_price');
    $sales->cancelOrder($o['order_id']);

    // 100% xuất hiện trong danh sách tem cần in lại
    $labels = $prices->listLabelReprints('PENDING');
    assertTrue($labels['pending_count'] >= 20, 'All 20 price changes in PENDING label reprints');

    // Xuất in -> EXPORTED; Kho xác nhận thay tem (US-05) -> CONFIRMED và rời danh sách UNCONFIRMED
    $exported = $prices->exportLabels($ownerId, [$pcIds[0]]);
    assertEquals('EXPORTED', $exported['items'][0]['label_status']);
    $confirmed = $prices->confirmLabelReplaced($warehouseId, $pcIds[0]);
    assertEquals('CONFIRMED', $confirmed['label_status']);
});

runTest('US16_US17_US20_stockAdjustmentApproveReject_movementsAndLossReport', function () use ($inventory, $adjusts, $reports, $pdo, $warehouseId, $ownerId, $skuNoExpId) {
    $batchId = (int)$pdo->query("SELECT batch_id FROM batch WHERE sku_id = {$skuNoExpId} LIMIT 1")->fetchColumn();
    $before = $inventory->getAvailableQty($skuNoExpId);

    // 1. Đề xuất điều chỉnh giảm 3 do hàng hỏng -> PENDING không đổi tồn
    $p1 = $adjusts->propose($warehouseId, [
        'batch_id' => $batchId,
        'qty_diff' => -3,
        'reason_type' => 'DAMAGED',
        'reason_note' => 'Rau dập nát không bán được',
    ]);
    assertEquals($before, $inventory->getAvailableQty($skuNoExpId), 'PENDING adjustment must not change stock');

    // 2. Chủ duyệt -> tồn giảm 3, ghi STOCK_MOVEMENT + AUDIT_LOG
    $approved = $adjusts->approve($ownerId, $p1['adjustment_id'], 'Đồng ý hủy');
    assertEquals('APPROVED', $approved['status']);
    assertEquals($before - 3, $inventory->getAvailableQty($skuNoExpId));

    // 3. Đề xuất thứ 2 bị từ chối -> tồn giữ nguyên
    $p2 = $adjusts->propose($warehouseId, [
        'batch_id' => $batchId,
        'qty_diff' => -2,
        'reason_type' => 'STOCKTAKE',
        'reason_note' => 'Nhầm kiểm đếm',
    ]);
    $rejected = $adjusts->reject($ownerId, $p2['adjustment_id'], 'Đếm lại thấy đủ');
    assertEquals('REJECTED', $rejected['status']);
    assertEquals($before - 3, $inventory->getAvailableQty($skuNoExpId));

    // US-17: Tổng biến động tồn = tồn hiện tại
    $mov = $inventory->getStockMovements($skuNoExpId);
    assertEquals($mov['current_total_on_hand'], $mov['sum_of_movements'], 'Current stock equals sum of movements');

    // US-20: Báo cáo hao hụt ghi nhận đúng 3 sản phẩm hỏng
    $today = (new DateTimeImmutable('today'))->format('Y-m-d');
    $loss = $reports->getInventoryAndLossReport($today, $today);
    assertTrue($loss['summary']['loss_damaged'] >= 3, 'Loss report records DAMAGED qty >= 3');
});

runTest('US18_US19_US21_US22_alerts_revenueReport_auditLogs_andCsvBom', function () use ($reports, $pdo) {
    $today = (new DateTimeImmutable('today'))->format('Y-m-d');

    // US-18: Cảnh báo tồn thấp & cận hạn
    $alerts = $reports->getAlerts();
    assertTrue($alerts['total_alerts'] >= 1, 'Alerts generated for low stock / near expiry');

    // US-19: Báo cáo doanh thu khớp 100% tổng đơn PAID trong kỳ
    $rev = $reports->getRevenueReport($today, $today, 'day');
    $paidSum = (int)$pdo->query("SELECT COALESCE(SUM(total_amount), 0) FROM sales_order WHERE status = 'PAID' AND DATE(paid_at) = '{$today}'")->fetchColumn();
    assertEquals($paidSum, $rev['summary']['grand_total'], 'Revenue report equals sum of PAID orders (0đ error)');
    assertEquals($rev['summary']['cash_total'] + $rev['summary']['qr_total'], $rev['summary']['grand_total']);

    $qrRep = $reports->getQrReconciliationReport($today, $today);
    assertTrue($qrRep['summary']['matched_auto_count'] >= 1 && $qrRep['summary']['manual_count'] >= 1, 'QR reconciliation counts auto & manual');

    // US-21: Lọc nhật ký thao tác
    $logs = $reports->listAuditLogs(null, 'PRICE_CHANGE', $today, $today, 1, 20);
    assertTrue($logs['total'] >= 20, 'Audit logs contain PRICE_CHANGE entries');

    // US-22: Xuất CSV có UTF-8 BOM
    $csv = AlertAndReportService::formatCsvWithBom(['Kỳ', 'Doanh thu'], [[$today, $rev['summary']['grand_total']]]);
    assertTrue(str_starts_with($csv, "\xEF\xBB\xBF"), 'CSV starts with UTF-8 BOM');
});

echo "\n=== 7. KIỂM THỬ CACHE BACKEND (HIT / MISS / INVALIDATION) ===\n";

runTest('PERF_cacheHitAndInvalidation_categoriesAndReports', function () use ($categories, $reports) {
    Cache::flush();

    // 1. CategoryService: lần 1 MISS, lần 2 HIT, sau create() tự xóa cache
    $categories->listAll();
    assertEquals(false, Cache::lastHit(), 'First categories call must be MISS');
    $categories->listAll();
    assertEquals(true, Cache::lastHit(), 'Second categories call must be HIT');

    $created = $categories->create(['category_name' => 'Nhóm Test Cache', 'min_stock_default' => 5, 'near_expiry_days' => 7]);
    $after = $categories->listAll();
    assertEquals(false, Cache::lastHit(), 'Cache must be invalidated after create category');
    $found = array_filter($after['items'], fn($c) => $c['category_id'] === $created['category_id']);
    assertTrue(count($found) === 1, 'New category appears after invalidation');

    // 2. Dashboard / Alerts cache: lần 1 MISS, lần 2 HIT, invalidateReportCaches() xóa ngay
    $reports->getDashboardSummary();
    $reports->getDashboardSummary();
    assertEquals(true, Cache::lastHit(), 'Second dashboard call hits cache');
    Cache::invalidateReportCaches();
    $reports->getDashboardSummary();
    assertEquals(false, Cache::lastHit(), 'Dashboard misses right after invalidateReportCaches()');
});

echo "\n=== 8. KIỂM THỬ BẢO MẬT (RATE LIMIT, SQLI, JWT, IDOR, CSV INJECTION) ===\n";

runTest('SEC_loginBruteForceRateLimit_blocksAfter5Failures', function () use ($auth, $pdo) {
    Cache::flush();
    $ip = '192.0.2.55';
    for ($i = 1; $i <= 5; $i++) {
        expectApiError(fn() => $auth->login('owner', 'SaiMatKhau#' . $i, $ip), 401, 'BAD_CREDENTIALS');
    }
    // Lần thứ 6 phải bị chặn HTTP 429 TOO_MANY_REQUESTS + ghi AUDIT_LOG
    expectApiError(fn() => $auth->login('owner', 'Owner@123', $ip), 429, 'TOO_MANY_REQUESTS');
    $cnt = (int)$pdo->query("SELECT COUNT(*) FROM audit_log WHERE action = 'LOGIN_RATE_LIMITED'")->fetchColumn();
    assertTrue($cnt >= 1, 'LOGIN_RATE_LIMITED must be logged');

    // Kiểm tra đăng nhập thành công từ IP hợp lệ khác vẫn hoạt động & xóa rate limit khi đúng mật khẩu
    $ok = $auth->login('owner', 'Owner@123', '192.0.2.99');
    assertEquals('owner', $ok['user']['username']);
    Cache::flush();
});

runTest('SEC_sqlInjectionResistance_andJwtTampering', function () use ($auth, $skus, $sales, $shifts, $cashierId, $ownerId) {
    // 1. SQL injection payloads ở login và tìm kiếm SKU không được phép vượt xác thực hay lỗi SQL
    expectApiError(fn() => $auth->login("' OR '1'='1", "' OR '1'='1", '198.51.100.1'), 401, 'BAD_CREDENTIALS');
    expectApiError(fn() => $auth->login("owner' --", 'anything', '198.51.100.1'), 401, 'BAD_CREDENTIALS');
    $sqliList = $skus->listSkus("'; DROP TABLE sku; --");
    assertEquals(0, $sqliList['total'], 'SQLi search returns safe empty result');

    // 2. Giả mạo chữ ký JWT -> bị từ chối null / 401 UNAUTHENTICATED
    $validJwt = Jwt::encode($ownerId);
    $parts = explode('.', $validJwt);
    $tamperedJwt = $parts[0] . '.' . $parts[1] . '.forged_sig_123';
    assertEquals(null, Jwt::decodeUserId($tamperedJwt), 'Tampered JWT signature rejected');
    expectApiError(
        fn() => $auth->authenticate(new Request('GET', '/auth/me', [], [], [Jwt::COOKIE_NAME => $tamperedJwt])),
        401,
        'UNAUTHENTICATED'
    );

    // 3. IDOR: Thu ngân B không được đọc hoặc hủy đơn của ca Thu ngân khác nếu không phải chủ ca
    $c2Orders = $sales->listOrders(null, 999999, false);
    assertEquals(0, count($c2Orders['items']), 'Cashier cannot list other cashiers orders');
});

runTest('SEC_csvFormulaInjectionSanitized', function () {
    $csv = AlertAndReportService::formatCsvWithBom(
        ['Sản phẩm', 'Số tiền', 'Số lượng điều chỉnh'],
        [
            ['=CMD("calc")', 50000, -3],
            ['+SUM(A1:A2)', '@HYPERLINK("http://evil.test")', '-not-a-number'],
        ]
    );
    assertTrue(str_contains($csv, "'=CMD("), 'Formula starting with = must be prefixed with single quote');
    assertTrue(str_contains($csv, "'+SUM("), 'Formula starting with + must be prefixed with single quote');
    assertTrue(str_contains($csv, "'@HYPERLINK("), 'Formula starting with @ must be prefixed with single quote');
    assertTrue(str_contains($csv, ',-3'), 'Pure negative integer -3 must remain unquoted numeric');
    assertTrue(str_contains($csv, "'-not-a-number"), 'Text starting with - must be neutralized');
});

echo "\n==================================================\n";
echo "KẾT QUẢ KIỂM THỬ BACKEND: {$passed} ĐẠT / " . ($passed + $failed) . " TỔNG\n";
echo "==================================================\n";
exit($failed > 0 ? 1 : 0);
