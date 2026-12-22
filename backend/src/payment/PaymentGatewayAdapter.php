<?php
declare(strict_types=1);

namespace App\Payment;

/**
 * Interface lớp tích hợp cổng thanh toán (NFR-09, R4).
 * Đổi từ cổng giả lập sang cổng thật chỉ cần thay adapter triển khai interface này,
 * không phải sửa nghiệp vụ đối soát trong PaymentService.
 */
interface PaymentGatewayAdapter
{
    public function verifySignature(string $rawBody, string $signature): bool;

    public function signPayload(string $rawBody): string;

    /**
     * @return array{bank_txn_id: string, order_ref: string, amount: int}
     */
    public function parseWebhookPayload(string $rawBody): array;

    public function buildQrContent(string $refCode, int $amount): string;
}
