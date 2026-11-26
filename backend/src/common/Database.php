<?php
declare(strict_types=1);

namespace App\Common;

use PDO;

final class Database
{
    private static ?PDO $pdo = null;

    public static function connect(?string $dbNameOverride = null): PDO
    {
        if (self::$pdo !== null && $dbNameOverride === null) {
            return self::$pdo;
        }

        $host = Env::get('DB_HOST', '127.0.0.1');
        $port = Env::get('DB_PORT', '3306');
        $db   = $dbNameOverride ?? Env::get('DB_NAME', 'taphoa_pos');
        $user = Env::get('DB_USER', 'root');
        $pass = Env::get('DB_PASS', '');

        $pdo = new PDO(
            "mysql:host={$host};port={$port};dbname={$db};charset=utf8mb4",
            $user,
            $pass,
            [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
                PDO::ATTR_STRINGIFY_FETCHES  => false,
            ]
        );
        $pdo->exec("SET time_zone = '+07:00'");
        $pdo->exec("SET NAMES utf8mb4");

        if ($dbNameOverride === null) {
            self::$pdo = $pdo;
        }
        return $pdo;
    }

    public static function setConnection(?PDO $pdo): void
    {
        self::$pdo = $pdo;
    }
}
