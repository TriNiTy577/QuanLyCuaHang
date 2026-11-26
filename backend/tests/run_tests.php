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
use App\Catalog\SkuService;
use App\Common\ApiException;
use App\Common\Database;
use App\Common\Env;
use App\Common\Jwt;
use App\Common\Request;
use App\Inventory\InventoryService;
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

$pdo = Database::connect($testDb);
$audit     = new AuditService($pdo);
$auth      = new AuthService($pdo, $audit);
$users     = new UserService($pdo, $audit);
$categories = new CategoryService($pdo);
$skus      = new SkuService($pdo);
$csvImport = new CsvImportService($pdo);
$inventory = new InventoryService($pdo);
$shifts    = new ShiftService($pdo, $audit);
$sales     = new SalesService($pdo, $inventory);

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

echo "\n==================================================\n";
echo "KẾT QUẢ KIỂM THỬ BACKEND: {$passed} ĐẠT / " . ($passed + $failed) . " TỔNG\n";
echo "==================================================\n";
exit($failed > 0 ? 1 : 0);
