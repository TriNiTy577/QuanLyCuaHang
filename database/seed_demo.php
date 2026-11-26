<?php
declare(strict_types=1);

/**
 * Nạp dữ liệu demo cho Sprint 1–2 (profile demo).
 * Cách dùng:
 *   C:\xampp\php\php.exe database\seed_demo.php [--db=taphoa_pos]
 */

require_once __DIR__ . '/../backend/src/common/Env.php';

use App\Common\Env;

Env::load(dirname(__DIR__) . '/.env');
date_default_timezone_set('Asia/Ho_Chi_Minh');

$dbOverride = null;
foreach ($argv as $arg) {
    if (str_starts_with($arg, '--db=')) {
        $dbOverride = substr($arg, 5);
    }
}

$host = Env::get('DB_HOST', '127.0.0.1');
$port = Env::get('DB_PORT', '3306');
$dbName = $dbOverride ?: Env::get('DB_NAME', 'taphoa_pos');
$user = Env::get('DB_USER', 'root');
$pass = Env::get('DB_PASS', '');

$pdo = new PDO(
    "mysql:host={$host};port={$port};dbname={$dbName};charset=utf8mb4",
    $user,
    $pass,
    [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]
);
$pdo->exec("SET time_zone = '+07:00'");

$pdo->beginTransaction();

try {
    // 1. Tạo tài khoản demo: cashier, warehouse, multi (giữ cả CASHIER + WAREHOUSE)
    $demoUsers = [
        ['cashier',   'Cashier@123',   'Trần Thu Ngân',       ['CASHIER']],
        ['warehouse', 'Warehouse@123', 'Lê Nhân Viên Kho',    ['WAREHOUSE']],
        ['multi',     'Multi@123',     'Phạm Đa Vai Trò',     ['CASHIER', 'WAREHOUSE']],
    ];

    $roleMap = $pdo->query("SELECT role_code, role_id FROM role")->fetchAll(PDO::FETCH_KEY_PAIR);

    foreach ($demoUsers as [$username, $plainPass, $fullName, $roles]) {
        $stmt = $pdo->prepare("SELECT user_id FROM user_account WHERE LOWER(username) = LOWER(?)");
        $stmt->execute([$username]);
        $userId = $stmt->fetchColumn();

        if (!$userId) {
            $hash = password_hash($plainPass, PASSWORD_BCRYPT, ['cost' => 10]);
            $ins = $pdo->prepare("INSERT INTO user_account (username, password_hash, full_name, status) VALUES (?, ?, ?, 'ACTIVE')");
            $ins->execute([$username, $hash, $fullName]);
            $userId = (int)$pdo->lastInsertId();
        }

        foreach ($roles as $rc) {
            $insRole = $pdo->prepare("INSERT IGNORE INTO user_role (user_id, role_id) VALUES (?, ?)");
            $insRole->execute([$userId, $roleMap[$rc]]);
        }
    }

    $warehouseUserId = (int)$pdo->query("SELECT user_id FROM user_account WHERE username = 'warehouse'")->fetchColumn();

    // 2. Tạo các SKU kịch bản demo
    $demoSkus = [
        // [barcode, internal_code, sku_name, unit, price, category_id, has_expiry, min_stock, status]
        ['8934673100015', 'NB00000001', 'Sữa tươi hộp 1L (demo FEFO)',           'hộp',  32000, 3, 1, 10, 'ACTIVE'],
        ['8934673100022', 'NB00000002', 'Nước ngọt lon 330ml (demo tồn 1)',      'lon',  10000, 2, 1,  5, 'ACTIVE'],
        ['8934673100039', 'NB00000003', 'Sữa chua uống lốc 4 (demo hết hạn)',    'lốc',  24000, 3, 1, 10, 'ACTIVE'],
        ['8934673100046', 'NB00000004', 'Bánh quy bơ hộp thiếc (demo ngừng bán)','hộp',  45000, 5, 1,  5, 'DISCONTINUED'],
        ['8934673100053', 'NB00000005', 'Mì gói Hảo Hảo tôm chua cay',           'gói',   4500, 1, 1, 30, 'ACTIVE'],
        [null,            'NB00000006', 'Rau muống bó (mã nội bộ)',              'bó',    8000, 8, 0,  5, 'ACTIVE'],
        ['8934673100060', 'NB00000007', 'Dầu ăn Neptune Light 1L',               'chai', 50000, 4, 1, 10, 'ACTIVE'],
        ['8934673100077', 'NB00000008', 'Nước mắm Nam Ngư 750ml',                'chai', 35000, 4, 1, 10, 'ACTIVE'],
        ['8934673100084', 'NB00000009', 'Gạo ST25 túi 5kg',                      'túi', 150000, 1, 1,  5, 'ACTIVE'],
        ['8934673100091', 'NB00000010', 'Chổi quét nhà cán nhựa',                'cái',  35000, 7, 0,  3, 'ACTIVE'],
    ];

    $skuIds = [];
    foreach ($demoSkus as $s) {
        $stmt = $pdo->prepare("SELECT sku_id FROM sku WHERE internal_code = ?");
        $stmt->execute([$s[1]]);
        $id = $stmt->fetchColumn();
        if (!$id) {
            $ins = $pdo->prepare("
                INSERT INTO sku (barcode, internal_code, sku_name, unit, price, category_id, has_expiry, min_stock, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");
            $ins->execute($s);
            $id = (int)$pdo->lastInsertId();
        }
        $skuIds[$s[1]] = (int)$id;
    }

    // 3. Tạo phiếu nhập kho khởi tạo & các đợt hàng (tính ngày động theo ngày chạy seed)
    $checkReceipt = $pdo->query("SELECT receipt_id FROM goods_receipt WHERE delivery_note_no = 'PG-DEMO-INIT'")->fetchColumn();
    if (!$checkReceipt) {
        $pdo->prepare("
            INSERT INTO goods_receipt (delivery_note_no, status, created_by, confirmed_at)
            VALUES ('PG-DEMO-INIT', 'CONFIRMED', ?, CURRENT_TIMESTAMP(3))
        ")->execute([$warehouseUserId]);
        $receiptId = (int)$pdo->lastInsertId();

        $today = new DateTimeImmutable('today');
        $d9  = $today->modify('+9 days')->format('Y-m-d');
        $d40 = $today->modify('+40 days')->format('Y-m-d');
        $d90 = $today->modify('+90 days')->format('Y-m-d');
        $d180 = $today->modify('+180 days')->format('Y-m-d');
        $dExpired = $today->modify('-5 days')->format('Y-m-d');

        $batchDefs = [
            // [internal_code, expiry_date, qty]
            ['NB00000001', $d9,       5],   // Đợt A (FEFO - hết hạn sau 9 ngày)
            ['NB00000001', $d40,     20],   // Đợt B (FEFO - hết hạn sau 40 ngày)
            ['NB00000002', $d90,      1],   // Tồn = 1 (demo chống bán âm PoC-1)
            ['NB00000003', $dExpired, 10],  // Đợt đã hết hạn (demo AC15.4)
            ['NB00000005', $d180,   100],   // Mì gói
            ['NB00000006', null,     30],   // Hàng không có HSD
            ['NB00000007', $d180,    40],   // Dầu ăn 50.000đ
            ['NB00000008', $d180,    40],   // Nước mắm 35.000đ
            ['NB00000009', $d180,    20],   // Gạo 150.000đ
            ['NB00000010', null,     15],   // Chổi không HSD
        ];

        foreach ($batchDefs as [$code, $exp, $qty]) {
            $skuId = $skuIds[$code];
            $insBatch = $pdo->prepare("INSERT INTO batch (sku_id, expiry_date, qty_on_hand) VALUES (?, ?, ?)");
            $insBatch->execute([$skuId, $exp, $qty]);
            $batchId = (int)$pdo->lastInsertId();

            $insLine = $pdo->prepare("
                INSERT INTO goods_receipt_line (receipt_id, sku_id, batch_id, quantity, expiry_date)
                VALUES (?, ?, ?, ?, ?)
            ");
            $insLine->execute([$receiptId, $skuId, $batchId, $qty, $exp]);
            $lineId = (int)$pdo->lastInsertId();

            $insMov = $pdo->prepare("
                INSERT INTO stock_movement (batch_id, movement_type, qty_change, receipt_line_id, created_by)
                VALUES (?, 'RECEIPT', ?, ?, ?)
            ");
            $insMov->execute([$batchId, $qty, $lineId, $warehouseUserId]);
        }
    }

    $pdo->commit();
    echo "[seed-demo] Đã nạp dữ liệu demo thành công trên `{$dbName}`.\n";
    echo "  Tài khoản demo:\n";
    echo "    - owner     / Owner@123     (Chủ cửa hàng)\n";
    echo "    - cashier   / Cashier@123   (Thu ngân)\n";
    echo "    - warehouse / Warehouse@123 (Nhân viên kho)\n";
    echo "    - multi     / Multi@123     (Thu ngân + Nhân viên kho)\n";
} catch (Throwable $e) {
    $pdo->rollBack();
    fwrite(STDERR, "[seed-demo] Lỗi: " . $e->getMessage() . "\n");
    exit(1);
}
