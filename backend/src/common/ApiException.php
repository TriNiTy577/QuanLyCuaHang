<?php
declare(strict_types=1);

namespace App\Common;

use RuntimeException;

final class ApiException extends RuntimeException
{
    public int $statusCode;
    public string $errorCode;
    /** @var array<string, mixed> */
    public array $details;

    /**
     * @param array<string, mixed> $details
     */
    public function __construct(
        int $statusCode,
        string $errorCode,
        string $message,
        array $details = []
    ) {
        parent::__construct($message, $statusCode);
        $this->statusCode = $statusCode;
        $this->errorCode  = $errorCode;
        $this->details    = $details;
    }
}
