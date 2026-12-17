<?php
declare(strict_types=1);

namespace App\Payment;

use App\Common\ApiException;
use App\Common\Env;

/**
 * Adapter cho dịch vụ giả lập cổng thanh toán / VietQR (PoC-2, NFR-09).
 */
final class SimulatedGatewayAdapter implements PaymentGatewayAdapter
{
    private string $secret;

    public function __construct(?string $secret = null)
    {
        $this->secret = $secret ?? (Env::get('WEBHOOK_SECRET', 'taphoa-webhook-hmac-secret-2026') ?? 'taphoa-webhook-hmac-secret-2026');
    }

    public function signPayload(string $rawBody): string
    {
        return hash_hmac('sha256', $rawBody, $this->secret);
    }

    public function verifySignature(string $rawBody, string $signature): bool
    {
        if ($signature === '') {
            return false;
        }
        $expected = $this->signPayload($rawBody);
        return hash_equals($expected, trim($signature));
    }

    public function parseWebhookPayload(string $rawBody): array
    {
        $data = json_decode($rawBody, true);
        if (!is_array($data)) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Nội dung webhook không phải JSON hợp lệ');
        }
        $bankTxnId = trim((string)($data['bank_txn_id'] ?? ''));
        $orderRef  = trim((string)($data['order_ref'] ?? $data['description'] ?? ''));
        $amount    = isset($data['amount']) && is_numeric($data['amount']) ? (int)$data['amount'] : 0;

        if ($bankTxnId === '' || $amount <= 0) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Thiếu bank_txn_id hoặc số tiền không hợp lệ');
        }

        // Trích mã đơn dạng HD + 11 chữ số nếu nằm trong nội dung chuyển khoản dài
        if (preg_match('/(HD\d{11})/i', $orderRef, $m)) {
            $orderRef = strtoupper($m[1]);
        }

        return [
            'bank_txn_id' => $bankTxnId,
            'order_ref'   => $orderRef,
            'amount'      => $amount,
        ];
    }

    public function buildQrContent(string $refCode, int $amount): string
    {
        $bin     = Env::get('QR_BANK_BIN', '970422');
        $account = Env::get('QR_BANK_ACCOUNT', '0123456789');
        $name    = Env::get('QR_ACCOUNT_NAME', 'TAP HOA NHOM 6');
        // Chuỗi chuẩn thông tin thanh toán QR (chứa đúng mã đơn & số tiền, hiển thị rõ khi quét)
        return "VIETQR|BIN:{$bin}|ACC:{$account}|NAME:{$name}|AMT:{$amount}|REF:{$refCode}";
    }
}
