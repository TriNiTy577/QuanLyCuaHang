<?php
declare(strict_types=1);

/**
 * Migration runner cho XAMPP MariaDB/MySQL.
 * Cách dùng:
 *   C:\xampp\php\php.exe database\migrate.php [--fresh] [--db=taphoa_pos]
 */

require_once __DIR__ . '/../backend/src/common/Env.php';

use App\Common\Env;

Env::load(dirname(__DIR__) . '/.env');

$fresh = in_array('--fresh', $argv, true);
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
    "mysql:host={$host};port={$port};charset=utf8mb4",
    $user,
    $pass,
    [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]
);

$pdo->exec("SET time_zone = '+07:00'");

if ($fresh) {
    $pdo->exec("DROP DATABASE IF EXISTS `{$dbName}`");
    echo "[migrate] Đã xóa CSDL cũ `{$dbName}`.\n";
}

$pdo->exec("CREATE DATABASE IF NOT EXISTS `{$dbName}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$pdo->exec("USE `{$dbName}`");

$pdo->exec("
    CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(100) NOT NULL PRIMARY KEY,
        applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
");

$applied = $pdo->query("SELECT version FROM schema_migrations")->fetchAll(PDO::FETCH_COLUMN);
$appliedSet = array_flip($applied);

$files = glob(__DIR__ . '/migrations/V*.sql');
sort($files, SORT_NATURAL);

foreach ($files as $file) {
    $version = basename($file);
    if (isset($appliedSet[$version])) {
        echo "[migrate] Bỏ qua (đã chạy): {$version}\n";
        continue;
    }

    echo "[migrate] Đang chạy: {$version} ... ";
    $sql = file_get_contents($file);

    // Tách các câu lệnh SQL theo dấu ';' ở cuối dòng
    $statements = [];
    $buffer = '';
    foreach (explode("\n", str_replace(["\r\n", "\r"], "\n", $sql)) as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '--')) {
            continue;
        }
        $buffer .= $line . "\n";
        if (str_ends_with($trimmed, ';')) {
            $statements[] = trim($buffer);
            $buffer = '';
        }
    }
    if (trim($buffer) !== '') {
        $statements[] = trim($buffer);
    }

    foreach ($statements as $stmt) {
        $pdo->exec($stmt);
    }

    // Cập nhật đúng hash mật khẩu Owner@123 sau khi chạy V2__seed_base.sql
    if ($version === 'V2__seed_base.sql') {
        $ownerHash = password_hash('Owner@123', PASSWORD_BCRYPT, ['cost' => 10]);
        $upd = $pdo->prepare("UPDATE user_account SET password_hash = ? WHERE username = 'owner'");
        $upd->execute([$ownerHash]);
    }

    $ins = $pdo->prepare("INSERT INTO schema_migrations (version) VALUES (?)");
    $ins->execute([$version]);
    echo "OK\n";
}

echo "[migrate] Hoàn tất migration trên CSDL `{$dbName}`.\n";
