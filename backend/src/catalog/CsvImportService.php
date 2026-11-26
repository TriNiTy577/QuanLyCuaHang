<?php
declare(strict_types=1);

namespace App\Catalog;

use App\Common\ApiException;
use PDO;

/**
 * Xử lý nhập danh mục SKU từ CSV (US-03: AC3.1, AC3.2, AC3.3).
 * Hỗ trợ UTF-8 (có/không BOM), dấu phân cách ',' hoặc ';'.
 * Lưu phiên xem trước trên đĩa với TTL 30 phút.
 */
final class CsvImportService
{
    private const REQUIRED_COLUMNS = ['barcode', 'sku_name', 'unit', 'price', 'category_name', 'has_expiry'];
    private const CACHE_TTL_SECONDS = 1800; // 30 phút

    private PDO $pdo;
    private string $storageDir;

    public function __construct(PDO $pdo, ?string $storageDir = null)
    {
        $this->pdo = $pdo;
        $this->storageDir = $storageDir ?? dirname(__DIR__, 2) . '/storage/imports';
        if (!is_dir($this->storageDir)) {
            mkdir($this->storageDir, 0775, true);
        }
    }

    /**
     * Phân tích nội dung CSV, kiểm tra cột bắt buộc và từng dòng, lưu phiên preview.
     * @return array<string, mixed>
     */
    public function previewFromContent(string $rawContent): array
    {
        $this->cleanupExpired();

        // Xóa UTF-8 BOM nếu có
        if (str_starts_with($rawContent, "\xEF\xBB\xBF")) {
            $rawContent = substr($rawContent, 3);
        }

        $rawContent = str_replace(["\r\n", "\r"], "\n", $rawContent);
        $lines = explode("\n", $rawContent);

        // Tìm dòng tiêu đề đầu tiên không rỗng
        $headerLine = '';
        $startIndex = 0;
        foreach ($lines as $idx => $line) {
            if (trim($line) !== '') {
                $headerLine = $line;
                $startIndex = $idx + 1;
                break;
            }
        }

        if ($headerLine === '') {
            throw new ApiException(400, 'CSV_MISSING_COLUMN', 'File CSV rỗng hoặc thiếu dòng tiêu đề', [
                'missing_columns' => self::REQUIRED_COLUMNS,
            ]);
        }

        // Tự động nhận diện dấu phân cách ',' hoặc ';'
        $delimiter = self::detectDelimiter($headerLine);
        $headers = array_map(fn($h) => strtolower(trim((string)$h)), str_getcsv($headerLine, $delimiter));

        $missing = array_values(array_diff(self::REQUIRED_COLUMNS, $headers));
        if (!empty($missing)) {
            throw new ApiException(
                400,
                'CSV_MISSING_COLUMN',
                'File thiếu cột bắt buộc: ' . implode(', ', $missing),
                ['missing_columns' => $missing]
            );
        }

        // Nạp danh sách nhóm hàng và mã vạch hiện có trong CSDL
        $categories = [];
        foreach ($this->pdo->query("SELECT category_id, category_name FROM category")->fetchAll() as $c) {
            $categories[mb_strtolower(trim($c['category_name']), 'UTF-8')] = (int)$c['category_id'];
        }

        $existingBarcodes = [];
        foreach ($this->pdo->query("SELECT barcode FROM sku WHERE barcode IS NOT NULL")->fetchAll(PDO::FETCH_COLUMN) as $b) {
            $existingBarcodes[(string)$b] = true;
        }

        $seenInFile = [];
        $parsedRows = [];
        $validRows  = [];
        $errorRows  = [];

        $rowNumber = 1; // Dòng dữ liệu bắt đầu từ 1 (sau header)
        for ($i = $startIndex; $i < count($lines); $i++) {
            $line = $lines[$i];
            if (trim($line) === '') {
                continue;
            }
            $rowNumber++;
            $cols = str_getcsv($line, $delimiter);
            $rowMap = [];
            foreach ($headers as $colIdx => $colName) {
                $rowMap[$colName] = isset($cols[$colIdx]) ? trim((string)$cols[$colIdx]) : '';
            }

            $errors = [];

            $barcode  = $rowMap['barcode'] ?? '';
            $skuName  = $rowMap['sku_name'] ?? '';
            $unit     = $rowMap['unit'] ?? '';
            $priceRaw = $rowMap['price'] ?? '';
            $catName  = $rowMap['category_name'] ?? '';
            $expRaw   = $rowMap['has_expiry'] ?? '';
            $minRaw   = $rowMap['min_stock'] ?? '';

            if ($skuName === '') {
                $errors[] = 'Thiếu tên hàng (sku_name)';
            }
            if ($unit === '') {
                $errors[] = 'Thiếu đơn vị tính (unit)';
            }

            // Kiểm tra giá là số nguyên >= 0
            $price = null;
            if ($priceRaw === '' || !preg_match('/^\d+$/', $priceRaw)) {
                $errors[] = "Sai định dạng giá ('{$priceRaw}')";
            } else {
                $price = (int)$priceRaw;
            }

            // Kiểm tra nhóm hàng (không tự tạo nhóm)
            $catKey = mb_strtolower($catName, 'UTF-8');
            $categoryId = $categories[$catKey] ?? null;
            if ($categoryId === null) {
                $errors[] = "Nhóm hàng không tồn tại ('{$catName}')";
            }

            // Kiểm tra has_expiry
            $hasExpiry = self::parseBool($expRaw);
            if ($hasExpiry === null) {
                $errors[] = "Giá trị có hạn sử dụng không hợp lệ ('{$expRaw}')";
            }

            // Kiểm tra min_stock (tùy chọn)
            $minStock = null;
            if ($minRaw !== '') {
                if (!preg_match('/^\d+$/', $minRaw)) {
                    $errors[] = "Ngưỡng tồn tối thiểu không hợp lệ ('{$minRaw}')";
                } else {
                    $minStock = (int)$minRaw;
                }
            }

            // Kiểm tra mã vạch trùng trong CSDL hoặc trong cùng file (AC3.3)
            if ($barcode !== '') {
                if (isset($existingBarcodes[$barcode])) {
                    $errors[] = "Mã vạch '{$barcode}' đã tồn tại trong danh mục";
                } elseif (isset($seenInFile[$barcode])) {
                    $errors[] = "Mã vạch '{$barcode}' bị trùng với dòng {$seenInFile[$barcode]} trong file";
                } else {
                    $seenInFile[$barcode] = $rowNumber;
                }
            }

            $isValid = empty($errors);
            $rowResult = [
                'row_number'    => $rowNumber,
                'valid'         => $isValid,
                'errors'        => $errors,
                'error_message' => implode('; ', $errors),
                'barcode'       => $barcode === '' ? null : $barcode,
                'sku_name'      => $skuName,
                'unit'          => $unit,
                'price'         => $price,
                'price_raw'     => $priceRaw,
                'category_name' => $catName,
                'category_id'   => $categoryId,
                'has_expiry'    => $hasExpiry ?? false,
                'min_stock'     => $minStock,
            ];

            $parsedRows[] = $rowResult;
            if ($isValid) {
                $validRows[] = $rowResult;
            } else {
                $errorRows[] = $rowResult;
            }
        }

        // Sắp xếp dòng lỗi lên đầu để Chủ cửa hàng dễ kiểm tra
        usort($parsedRows, fn($a, $b) => ($a['valid'] <=> $b['valid']) ?: ($a['row_number'] <=> $b['row_number']));

        $importId = bin2hex(random_bytes(16));
        $cachePayload = [
            'import_id'   => $importId,
            'expires_at'  => time() + self::CACHE_TTL_SECONDS,
            'total_rows'  => count($parsedRows),
            'valid_count' => count($validRows),
            'error_count' => count($errorRows),
            'valid_rows'  => $validRows,
            'error_rows'  => $errorRows,
        ];

        file_put_contents(
            $this->cachePath($importId),
            json_encode($cachePayload, JSON_UNESCAPED_UNICODE)
        );

        return [
            'import_id'   => $importId,
            'total_rows'  => count($parsedRows),
            'valid_count' => count($validRows),
            'error_count' => count($errorRows),
            'rows'        => $parsedRows,
        ];
    }

    /**
     * Xác nhận lưu chỉ các dòng hợp lệ của phiên preview (AC3.1).
     * @return array<string, mixed>
     */
    public function confirm(string $importId): array
    {
        if (!preg_match('/^[a-f0-9]{32}$/', $importId)) {
            throw new ApiException(404, 'NOT_FOUND', 'Phiên nhập CSV không tồn tại hoặc đã hết hạn');
        }
        $path = $this->cachePath($importId);
        if (!is_file($path)) {
            throw new ApiException(404, 'NOT_FOUND', 'Phiên nhập CSV không tồn tại hoặc đã hết hạn');
        }

        $data = json_decode((string)file_get_contents($path), true);
        if (!is_array($data) || ($data['expires_at'] ?? 0) < time()) {
            @unlink($path);
            throw new ApiException(404, 'NOT_FOUND', 'Phiên nhập CSV đã hết hạn, vui lòng tải lại file');
        }

        $savedCount = 0;
        $skippedRows = $data['error_rows'] ?? [];

        $this->pdo->beginTransaction();
        try {
            $ins = $this->pdo->prepare("
                INSERT INTO sku (category_id, barcode, internal_code, sku_name, unit, price, has_expiry, min_stock, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
            ");
            $updCode = $this->pdo->prepare("UPDATE sku SET internal_code = ? WHERE sku_id = ?");
            $chkDup  = $this->pdo->prepare("SELECT sku_id FROM sku WHERE barcode = ?");

            foreach ($data['valid_rows'] as $row) {
                if ($row['barcode'] !== null) {
                    $chkDup->execute([$row['barcode']]);
                    if ($chkDup->fetchColumn()) {
                        $row['valid'] = false;
                        $row['error_message'] = "Mã vạch '{$row['barcode']}' đã tồn tại trong danh mục";
                        $skippedRows[] = $row;
                        continue;
                    }
                }
                $tempCode = 'TMP' . bin2hex(random_bytes(8));
                $ins->execute([
                    $row['category_id'],
                    $row['barcode'],
                    $tempCode,
                    $row['sku_name'],
                    $row['unit'],
                    $row['price'],
                    $row['has_expiry'] ? 1 : 0,
                    $row['min_stock'],
                ]);
                $skuId = (int)$this->pdo->lastInsertId();
                $updCode->execute([SkuService::formatInternalCode($skuId), $skuId]);
                $savedCount++;
            }

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }

        @unlink($path);

        return [
            'saved_count'   => $savedCount,
            'skipped_count' => count($skippedRows),
            'error_rows'    => $skippedRows,
        ];
    }

    public static function detectDelimiter(string $headerLine): string
    {
        $commaCount = substr_count($headerLine, ',');
        $semiCount  = substr_count($headerLine, ';');
        return $semiCount > $commaCount ? ';' : ',';
    }

    public static function parseBool(string $raw): ?bool
    {
        $v = mb_strtolower(trim($raw), 'UTF-8');
        if (in_array($v, ['1', 'true', 'có', 'co', 'yes', 'y'], true)) {
            return true;
        }
        if (in_array($v, ['0', 'false', 'không', 'khong', 'no', 'n'], true)) {
            return false;
        }
        return null;
    }

    private function cachePath(string $importId): string
    {
        return $this->storageDir . '/' . $importId . '.json';
    }

    private function cleanupExpired(): void
    {
        $files = glob($this->storageDir . '/*.json') ?: [];
        $now = time();
        foreach ($files as $f) {
            if (filemtime($f) < $now - self::CACHE_TTL_SECONDS) {
                @unlink($f);
            }
        }
    }
}
