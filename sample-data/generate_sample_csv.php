<?php
declare(strict_types=1);

/**
 * Script sinh dữ liệu mẫu CSV:
 *  - sample-data/skus_300.csv (300 dòng, 8 nhóm hàng, EAN-13 hợp lệ đầu 893, đúng 5 dòng lỗi có chủ đích)
 *  - sample-data/skus_broken_header.csv (thiếu cột price để demo AC3.2)
 *
 * Cách chạy:
 *   C:\xampp\php\php.exe sample-data\generate_sample_csv.php
 */

function ean13(int $seq): string
{
    // Tiền tố Việt Nam 893 + 9 chữ số
    $base = '893' . str_pad((string)$seq, 9, '0', STR_PAD_LEFT);
    $sum = 0;
    for ($i = 0; $i < 12; $i++) {
        $digit = (int)$base[$i];
        $sum += ($i % 2 === 0) ? $digit : $digit * 3;
    }
    $check = (10 - ($sum % 10)) % 10;
    return $base . $check;
}

$catalogTemplates = [
    'Mì & Thực phẩm khô' => [
        'has_expiry' => true,
        'units' => ['gói', 'ly', 'hộp', 'túi'],
        'items' => [
            'Mì Omachi xốt bò hầm', 'Mì Kokomi đại', 'Mì Indomie xào khô', 'Phở Cung Đình bò',
            'Bún gạo khô Vifon', 'Miến dong Phú Hương', 'Cháo tươi Cây Thị', 'Ngũ cốc dinh dưỡng',
            'Mì Miliket 2 tôm', 'Mì 3 Miền chua cay', 'Nui ống Safoco', 'Bột chiên giòn Aji-Quick',
        ],
        'price_min' => 4000, 'price_max' => 45000,
    ],
    'Nước giải khát' => [
        'has_expiry' => true,
        'units' => ['chai', 'lon', 'lốc'],
        'items' => [
            'Coca-Cola 330ml', 'Pepsi 390ml', 'Trà xanh Không Độ', 'Trà Ô Long Tea+ Plus',
            'Nước tăng lực Red Bull', 'Sting dâu 330ml', 'Nước suối Aquafina 500ml', 'Nước suối LaVie 500ml',
            'Nước khoáng Vĩnh Hảo', 'Nước cam Twister', '7Up chanh 330ml', 'Cà phê lon Birdy',
        ],
        'price_min' => 5000, 'price_max' => 60000,
    ],
    'Sữa & Chế phẩm từ sữa' => [
        'has_expiry' => true,
        'units' => ['hộp', 'lốc', 'bịch'],
        'items' => [
            'Sữa tươi Vinamilk 180ml', 'Sữa tươi TH true MILK 180ml', 'Sữa đặc Ông Thọ lon',
            'Sữa đặc Ngôi Sao Phương Nam', 'Sữa đậu nành Fami', 'Sữa Milo 180ml',
            'Sữa chua Vinamilk có đường', 'Sữa chua nha đam', 'Sữa Kun ca cao lúa mạch',
            'Phô mai Con Bò Cười', 'Sữa bột pha sẵn Grow', 'Sữa tươi Dutch Lady bịch',
        ],
        'price_min' => 7000, 'price_max' => 85000,
    ],
    'Gia vị & Dầu ăn' => [
        'has_expiry' => true,
        'units' => ['chai', 'gói', 'hũ'],
        'items' => [
            'Dầu ăn Simply 1L', 'Dầu ăn Tường An 1L', 'Nước mắm Chinsu 500ml', 'Nước tương Maggi 300ml',
            'Hạt nêm Knorr 400g', 'Bột ngọt Ajinomoto 454g', 'Tương ớt Chinsu 250g', 'Đường trắng Biên Hòa 1kg',
            'Muối i-ốt Visaco 500g', 'Tiêu đen xay 50g', 'Dầu hào Maggi 350g', 'Giấm gạo lên men',
        ],
        'price_min' => 6000, 'price_max' => 95000,
    ],
    'Bánh kẹo & Đồ ăn vặt' => [
        'has_expiry' => true,
        'units' => ['gói', 'hộp', 'cái'],
        'items' => [
            'Bánh ChocoPie hộp 12 cái', 'Bánh quy Oreo vani', 'Snack khoai tây Lay\'s', 'Snack Oishi tôm cay',
            'Bánh gạo One-One', 'Kẹo cao su Doublemint', 'Kẹo bạc hà Halls', 'Bánh bông lan Solite',
            'Đậu phộng da cá Tân Tân', 'Bánh Cosy Marie', 'Kẹo dẻo Haribo', 'Bánh AFC lúa mì',
        ],
        'price_min' => 5000, 'price_max' => 75000,
    ],
    'Hóa mỹ phẩm' => [
        'has_expiry' => false,
        'units' => ['chai', 'tuýp', 'túi', 'cục'],
        'items' => [
            'Dầu gội Clear bạc hà 340g', 'Dầu gội Sunsilk mềm mượt', 'Sữa tắm Lifebuoy 800g',
            'Kem đánh răng P/S 230g', 'Kem đánh răng Colgate 180g', 'Nước rửa chén Sunlight 750g',
            'Bột giặt OMO 800g', 'Nước xả vải Comfort 800ml', 'Xà bông cục Lifebuoy',
            'Nước lau sàn Sunlight 1L', 'Giấy ăn rút Bless You', 'Bàn chải đánh răng P/S',
        ],
        'price_min' => 12000, 'price_max' => 145000,
    ],
    'Đồ gia dụng nhỏ' => [
        'has_expiry' => false,
        'units' => ['cái', 'cuộn', 'vỉ', 'hộp'],
        'items' => [
            'Túi đựng rác tự hủy cuộn', 'Màng bọc thực phẩm 30m', 'Pin AA Panasonic vỉ 4',
            'Bật lửa gas tiện dụng', 'Bông rửa chén Scotch-Brite', 'Móc áo nhựa bộ 10',
            'Găng tay cao su rửa bát', 'Khăn lau bếp đa năng', 'Bóng đèn LED 9W',
            'Kéo văn phòng nhỏ', 'Băng keo trong cuộn lớn', 'Tăm tre tiệt trùng hộp',
        ],
        'price_min' => 8000, 'price_max' => 65000,
    ],
    'Rau củ & Thực phẩm tươi' => [
        'has_expiry' => false,
        'units' => ['bó', 'vỉ', 'kg', 'gói'],
        'items' => [
            'Trứng gà công nghiệp vỉ 10', 'Trứng vịt tươi vỉ 10', 'Hành lá tươi', 'Cà chua bi túi 500g',
            'Khoai tây Đà Lạt 1kg', 'Cà rốt tươi 500g', 'Tỏi khô túi 200g', 'Hành tím khô 200g',
            'Gừng tươi 200g', 'Chanh tươi không hạt 500g', 'Đậu phụ trắng bìa', 'Giá đỗ sạch gói 300g',
        ],
        'price_min' => 5000, 'price_max' => 45000,
    ],
];

$variants = ['Vị truyền thống', 'Gói tiết kiệm', 'Cỡ vừa', 'Cỡ lớn', 'Phiên bản mới'];

$rows = [];
$seq = 200001;
$catNames = array_keys($catalogTemplates);
$totalRows = 300;

for ($i = 1; $i <= $totalRows; $i++) {
    $catName = $catNames[($i - 1) % count($catNames)];
    $tpl = $catalogTemplates[$catName];
    $itemBase = $tpl['items'][(int)(($i - 1) / count($catNames)) % count($tpl['items'])];
    $variantIdx = (int)(($i - 1) / (count($catNames) * count($tpl['items']))) % count($variants);
    $skuName = "{$itemBase} - {$variants[$variantIdx]} #{$i}";
    $unit = $tpl['units'][$i % count($tpl['units'])];

    // Giá làm tròn đến 500đ
    $steps = (int)(($tpl['price_max'] - $tpl['price_min']) / 500);
    $price = $tpl['price_min'] + (($i * 7) % max(1, $steps)) * 500;

    // Khoảng 40% có hạn sử dụng (các nhóm thực phẩm/sữa/nước, một phần bánh kẹo)
    $hasExpiry = in_array($catName, ['Sữa & Chế phẩm từ sữa', 'Nước giải khát', 'Mì & Thực phẩm khô'], true)
        || ($catName === 'Bánh kẹo & Đồ ăn vặt' && $i % 3 === 0);

    // Một số dòng không có mã vạch (khoảng 10%)
    $barcode = ($i % 10 === 0) ? '' : ean13($seq++);
    $minStock = 5 + ($i % 4) * 5;

    $rows[] = [
        'barcode'       => $barcode,
        'sku_name'      => $skuName,
        'unit'          => $unit,
        'price'         => (string)$price,
        'category_name' => $catName,
        'has_expiry'    => $hasExpiry ? 'có' : 'không',
        'min_stock'     => (string)$minStock,
    ];
}

// Chèn ĐÚNG 5 dòng lỗi có chủ đích (theo mục 10 prompt):
// Lỗi 1 (dòng 15): sai định dạng giá (chữ)
$rows[14]['price'] = 'hai_muoi_nghin';
// Lỗi 2 (dòng 45): sai định dạng giá (số âm)
$rows[44]['price'] = '-15000';
// Lỗi 3 (dòng 100): trùng mã vạch trong cùng file (trùng với dòng 1)
$rows[99]['barcode'] = $rows[0]['barcode'];
// Lỗi 4 (dòng 150): trùng mã vạch đã có trong danh mục CSDL (Mì gói Hảo Hảo: 8934673100053)
$rows[149]['barcode'] = '8934673100053';
// Lỗi 5 (dòng 220): thiếu tên hàng
$rows[219]['sku_name'] = '';

// Ghi file skus_300.csv (UTF-8 với BOM để Excel tiếng Việt mở không lỗi font)
$csvPath = __DIR__ . '/skus_300.csv';
$fp = fopen($csvPath, 'wb');
fwrite($fp, "\xEF\xBB\xBF");
fputcsv($fp, ['barcode', 'sku_name', 'unit', 'price', 'category_name', 'has_expiry', 'min_stock']);
foreach ($rows as $r) {
    fputcsv($fp, array_values($r));
}
fclose($fp);

// Ghi file skus_broken_header.csv (thiếu cột price - demo AC3.2)
$brokenPath = __DIR__ . '/skus_broken_header.csv';
$fp2 = fopen($brokenPath, 'wb');
fwrite($fp2, "\xEF\xBB\xBF");
fputcsv($fp2, ['barcode', 'sku_name', 'unit', 'category_name', 'has_expiry', 'min_stock']);
fputcsv($fp2, [ean13(990001), 'Sản phẩm thiếu cột giá', 'cái', 'Đồ gia dụng nhỏ', 'không', '5']);
fclose($fp2);

echo "[sample-data] Đã sinh {$csvPath} (300 dòng, 5 dòng lỗi) và {$brokenPath}.\n";
