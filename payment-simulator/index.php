<?php
declare(strict_types=1);

/**
 * Dịch vụ Giả lập Cổng Thanh toán / Ngân hàng gửi Webhook có chữ ký HMAC-SHA256 (PoC-2, US-11, US-12).
 * Truy cập trên XAMPP: http://localhost/taphoa/payment-simulator/
 */

date_default_timezone_set('Asia/Ho_Chi_Minh');

require_once dirname(__DIR__) . '/backend/src/common/Env.php';
require_once dirname(__DIR__) . '/backend/src/common/Database.php';
require_once dirname(__DIR__) . '/backend/src/payment/PaymentGatewayAdapter.php';
require_once dirname(__DIR__) . '/backend/src/payment/SimulatedGatewayAdapter.php';

use App\Common\Database;
use App\Common\Env;
use App\Payment\SimulatedGatewayAdapter;

Env::load(dirname(__DIR__) . '/.env');
$adapter = new SimulatedGatewayAdapter();

$pdo = Database::connect();
$result = null;
$lastTxnId = $_POST['bank_txn_id'] ?? ('FT' . date('ymdHis') . random_int(100, 999));

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $scenario  = $_POST['scenario'] ?? 'valid';
    $orderRef  = trim((string)($_POST['order_ref'] ?? ''));
    $amount    = (int)($_POST['amount'] ?? 0);
    $bankTxnId = trim((string)($_POST['bank_txn_id'] ?? ''));

    if ($scenario === 'valid') {
        $bankTxnId = 'FT' . date('ymdHis') . random_int(100, 999);
    } elseif ($scenario === 'mismatch') {
        $bankTxnId = 'FT' . date('ymdHis') . random_int(100, 999);
        $amount = max(1000, $amount - 10000);
    } elseif ($scenario === 'late') {
        $bankTxnId = 'FT' . date('ymdHis') . random_int(100, 999);
        // Chủ động đánh dấu hết hạn để mô phỏng tiền đến trễ sau 5 phút
        if ($orderRef !== '') {
            $pdo->prepare("
                UPDATE qr_payment qp
                JOIN payment p ON p.payment_id = qp.payment_id
                JOIN sales_order o ON o.order_id = p.order_id
                SET qp.expires_at = DATE_SUB(CURRENT_TIMESTAMP(3), INTERVAL 1 MINUTE)
                WHERE o.ref_code = ? AND p.status = 'PENDING'
            ")->execute([$orderRef]);
        }
    } elseif ($scenario === 'bad_sig') {
        $bankTxnId = 'FT' . date('ymdHis') . random_int(100, 999);
    }
    // scenario === 'duplicate' giữ nguyên bank_txn_id cũ!

    $lastTxnId = $bankTxnId;
    $payload = json_encode([
        'bank_txn_id' => $bankTxnId,
        'order_ref'   => $orderRef,
        'amount'      => $amount,
    ], JSON_UNESCAPED_UNICODE);

    $signature = $scenario === 'bad_sig' ? 'invalid_signature_forged_12345' : $adapter->signPayload($payload);

    // Gọi nội bộ loopback để tránh giả mạo Host Header / SSRF
    $serverName = (string)($_SERVER['SERVER_NAME'] ?? '127.0.0.1');
    if (!preg_match('/^[a-zA-Z0-9.-]+$/', $serverName)) {
        $serverName = '127.0.0.1';
    }
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $port = (int)($_SERVER['SERVER_PORT'] ?? ($scheme === 'https' ? 443 : 80));
    $portPart = (($scheme === 'http' && $port !== 80) || ($scheme === 'https' && $port !== 443)) ? ":{$port}" : '';
    $basePath = str_starts_with($_SERVER['REQUEST_URI'] ?? '', '/taphoa') ? '/taphoa' : '';
    $webhookUrl = "{$scheme}://{$serverName}{$portPart}{$basePath}/api/v1/webhooks/payment";

    $ctx = stream_context_create([
        'http' => [
            'method'        => 'POST',
            'header'        => "Content-Type: application/json\r\nX-Webhook-Signature: {$signature}\r\n",
            'content'       => $payload,
            'ignore_errors' => true,
            'timeout'       => 10,
        ],
    ]);

    $t0 = microtime(true);
    $respBody = @file_get_contents($webhookUrl, false, $ctx);
    $elapsedMs = round((microtime(true) - $t0) * 1000, 1);
    $statusLine = $http_response_header[0] ?? 'HTTP/1.1 000';

    $result = [
        'scenario'   => $scenario,
        'url'        => $webhookUrl,
        'payload'    => $payload,
        'signature'  => $signature,
        'http'       => $statusLine,
        'elapsed_ms' => $elapsedMs,
        'body'       => $respBody,
    ];
}

// Danh sách đơn đang chờ QR để chọn nhanh 1-click
$pendingOrders = $pdo->query("
    SELECT o.order_id, o.ref_code, o.total_amount, o.status, qp.expires_at
    FROM sales_order o
    LEFT JOIN payment p ON p.order_id = o.order_id AND p.method = 'QR'
        AND p.payment_id = (SELECT MAX(p2.payment_id) FROM payment p2 WHERE p2.order_id = o.order_id AND p2.method = 'QR')
    LEFT JOIN qr_payment qp ON qp.payment_id = p.payment_id
    WHERE o.status IN ('AWAITING_QR', 'PENDING_REVIEW')
    ORDER BY o.order_id DESC
    LIMIT 10
")->fetchAll();
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('Referrer-Policy: strict-origin-when-cross-origin');
?>
<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Giả lập Cổng Thanh toán / Webhook — TapHoa PoC-2</title>
  <style>
    body { font-family: Inter, system-ui, sans-serif; background: #F9FAFB; color: #111827; margin: 0; padding: 24px; }
    .wrap { max-width: 820px; margin: 0 auto; }
    .card { background: #fff; border: 1px solid #E5E7EB; border-radius: 12px; padding: 20px; margin-bottom: 16px; box-shadow: 0 1px 3px rgba(0,0,0,.06); }
    h1 { font-size: 20px; margin: 0 0 6px; color: #2563EB; }
    .muted { color: #6B7280; font-size: 13px; }
    label { display: block; font-size: 13px; font-weight: 600; margin: 10px 0 4px; }
    input { width: 100%; padding: 10px 12px; border: 1px solid #D1D5DB; border-radius: 8px; font-size: 14px; box-sizing: border-box; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; margin-top: 14px; }
    button { padding: 10px 12px; border-radius: 8px; border: none; font-weight: 600; font-size: 13px; cursor: pointer; }
    .btn-primary { background: #2563EB; color: #fff; }
    .btn-amber { background: #D97706; color: #fff; }
    .btn-slate { background: #4B5563; color: #fff; }
    .btn-red { background: #DC2626; color: #fff; }
    .btn-outline { background: #EFF6FF; color: #1D4ED8; border: 1px solid #BFDBFE; padding: 6px 10px; font-size: 12px; }
    pre { background: #111827; color: #F9FAFB; padding: 12px; border-radius: 8px; overflow-x: auto; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 8px; border-bottom: 1px solid #E5E7EB; }
  </style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <h1>🏦 Dịch vụ Giả lập Ngân hàng / Webhook (PoC-2)</h1>
    <p class="muted">Ký HMAC-SHA256 thật bằng <code>WEBHOOK_SECRET</code> và gửi tới <code>POST /api/v1/webhooks/payment</code>.</p>
  </div>

  <div class="card">
    <h2 style="font-size:15px;margin:0 0 10px;">Đơn đang chờ thanh toán QR (bấm để điền nhanh)</h2>
    <?php if (empty($pendingOrders)): ?>
      <p class="muted">Hiện chưa có đơn nào đang ở trạng thái <code>AWAITING_QR</code>. Hãy tạo mã QR trên màn hình POS trước.</p>
    <?php else: ?>
      <table>
        <thead><tr><th>Mã đơn</th><th>Số tiền</th><th>Trạng thái</th><th>Hết hạn</th><th></th></tr></thead>
        <tbody>
        <?php foreach ($pendingOrders as $o): ?>
          <tr>
            <td><strong><?= htmlspecialchars($o['ref_code']) ?></strong></td>
            <td><?= number_format((int)$o['total_amount'], 0, ',', '.') ?>đ</td>
            <td><?= htmlspecialchars($o['status']) ?></td>
            <td><?= htmlspecialchars((string)$o['expires_at']) ?></td>
            <td>
              <button type="button" class="btn-outline"
                onclick="document.getElementById('order_ref').value='<?= htmlspecialchars($o['ref_code']) ?>';document.getElementById('amount').value='<?= (int)$o['total_amount'] ?>';">
                Chọn đơn này
              </button>
            </td>
          </tr>
        <?php endforeach; ?>
        </tbody>
      </table>
    <?php endif; ?>
  </div>

  <form method="post" class="card">
    <label for="order_ref">Mã tham chiếu đơn (order_ref)</label>
    <input id="order_ref" name="order_ref" value="<?= htmlspecialchars($_POST['order_ref'] ?? ($pendingOrders[0]['ref_code'] ?? '')) ?>" placeholder="VD: HD26120700001" required />

    <label for="amount">Số tiền chuyển (VNĐ)</label>
    <input id="amount" name="amount" type="number" value="<?= htmlspecialchars((string)($_POST['amount'] ?? ($pendingOrders[0]['total_amount'] ?? 0))) ?>" required />

    <label for="bank_txn_id">Mã giao dịch ngân hàng (giữ nguyên để test gửi lặp)</label>
    <input id="bank_txn_id" name="bank_txn_id" value="<?= htmlspecialchars($lastTxnId) ?>" />

    <div class="grid">
      <button type="submit" name="scenario" value="valid" class="btn-primary">1. Chuyển ĐÚNG số tiền</button>
      <button type="submit" name="scenario" value="duplicate" class="btn-slate">2. Gửi LẶP mã GD</button>
      <button type="submit" name="scenario" value="mismatch" class="btn-amber">3. Chuyển SAI số tiền (-10k)</button>
      <button type="submit" name="scenario" value="late" class="btn-amber">4. Đến TRỄ (sau 5 phút)</button>
      <button type="submit" name="scenario" value="bad_sig" class="btn-red">5. Giả mạo chữ ký (401)</button>
    </div>
  </form>

  <?php if ($result !== null): ?>
    <div class="card">
      <h2 style="font-size:15px;margin:0 0 8px;">Kết quả phản hồi (<?= htmlspecialchars($result['http']) ?> · <?= $result['elapsed_ms'] ?> ms)</h2>
      <p class="muted"><strong>Payload:</strong> <code><?= htmlspecialchars($result['payload']) ?></code></p>
      <p class="muted"><strong>X-Webhook-Signature:</strong> <code><?= htmlspecialchars($result['signature']) ?></code></p>
      <pre><?= htmlspecialchars((string)$result['body']) ?></pre>
    </div>
  <?php endif; ?>
</div>
</body>
</html>
