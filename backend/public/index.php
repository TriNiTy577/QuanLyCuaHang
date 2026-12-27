<?php
declare(strict_types=1);

/**
 * Front Controller cho REST API /api/v1/* (Đầy đủ Sprint 1–5 trên XAMPP Apache + PHP 8.0)
 */

date_default_timezone_set('Asia/Ho_Chi_Minh');

spl_autoload_register(function (string $class): void {
    $prefix = 'App\\';
    if (!str_starts_with($class, $prefix)) {
        return;
    }
    $rel = substr($class, strlen($prefix));
    $parts = explode('\\', $rel);
    $folder = strtolower(array_shift($parts));
    $file = dirname(__DIR__) . '/src/' . $folder . '/' . implode('/', $parts) . '.php';
    if (is_file($file)) {
        require_once $file;
    }
});

use App\Audit\AuditService;
use App\Auth\AuthService;
use App\Catalog\CategoryService;
use App\Catalog\CsvImportService;
use App\Catalog\PriceChangeService;
use App\Catalog\SkuService;
use App\Common\ApiException;
use App\Common\Database;
use App\Common\Env;
use App\Common\Jwt;
use App\Common\Request;
use App\Common\Response;
use App\Common\Router;
use App\Common\Cache;
use App\Common\RateLimiter;
use App\Common\SecurityHelper;
use App\Inventory\InventoryService;
use App\Inventory\StockAdjustmentService;
use App\Payment\PaymentService;
use App\Report\AlertAndReportService;
use App\Sales\SalesService;
use App\Shift\ShiftService;
use App\User\UserService;

Env::load(dirname(__DIR__, 2) . '/.env');

SecurityHelper::applyHeaders();
header('Cache-Control: no-store');

$origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
if ($origin !== '' && SecurityHelper::isAllowedLocalOrigin($origin)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, X-Webhook-Signature, If-None-Match');
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

if (Env::getBool('RATE_LIMIT_ENABLED', true)) {
    $limiter = new RateLimiter();
    $reqPath = (string)parse_url((string)($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
    $isLogin = str_ends_with(rtrim($reqPath, '/'), '/auth/login');
    $rl = $limiter->attempt(
        ($isLogin ? 'login:' : 'api:') . RateLimiter::clientIp(),
        $isLogin ? 15 : 240,
        60
    );
    if (!$rl['allowed']) {
        Response::error(
            429,
            'TOO_MANY_REQUESTS',
            'Bạn thao tác quá nhanh, vui lòng thử lại sau ' . $rl['retry_after'] . ' giây.'
        );
    }
}

try {
    $pdo        = Database::connect();
    $audit      = new AuditService($pdo);
    $auth       = new AuthService($pdo, $audit);
    $users      = new UserService($pdo, $audit);
    $categories = new CategoryService($pdo);
    $skus       = new SkuService($pdo);
    $prices     = new PriceChangeService($pdo, $audit);
    $csvImport  = new CsvImportService($pdo);
    $inventory  = new InventoryService($pdo);
    $adjusts    = new StockAdjustmentService($pdo, $audit);
    $shifts     = new ShiftService($pdo, $audit);
    $sales      = new SalesService($pdo, $inventory, $audit);
    $payments   = new PaymentService($pdo, $inventory, $sales, $audit);
    $reports    = new AlertAndReportService($pdo, $inventory);

    $cache = new Cache();
    $router = new Router();
    // --- HEALTH ---
    $router->add('GET', '/health', fn() => Response::json(['status' => 'ok', 'time' => date('c')]));

    // --- AUTH (US-01) ---
    $router->add('POST', '/auth/login', function (Request $req) use ($auth) {
        $res = $auth->login((string)($req->body['username'] ?? ''), (string)($req->body['password'] ?? ''));
        Jwt::setAuthCookie($res['token']);
        Response::json($res['user']);
    });

    $router->add('POST', '/auth/logout', function (Request $req) use ($auth) {
        $auth->authenticate($req);
        Jwt::clearAuthCookie();
        Response::noContent();
    });

    $router->add('GET', '/auth/me', function (Request $req) use ($auth) {
        $user = $auth->authenticate($req);
        Response::json($user);
    });

    // --- USERS (US-06, OWNER only) ---
    $router->add('GET', '/users', function (Request $req) use ($auth, $users) {
        $auth->requireRoles($req, ['OWNER']);
        Response::json($users->listUsers());
    });

    $router->add('POST', '/users', function (Request $req) use ($auth, $users) {
        $actor = $auth->requireRoles($req, ['OWNER']);
        Response::json($users->createUser($actor['user_id'], $req->body), 201);
    });

    $router->add('PATCH', '/users/{id}', function (Request $req) use ($auth, $users) {
        $actor = $auth->requireRoles($req, ['OWNER']);
        Response::json($users->updateUser($actor['user_id'], $req->paramInt('id'), $req->body));
    });

    $router->add('PUT', '/users/{id}/roles', function (Request $req) use ($auth, $users) {
        $actor = $auth->requireRoles($req, ['OWNER']);
        $roles = $req->body['roles'] ?? [];
        if (!is_array($roles)) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Danh sách vai trò không hợp lệ');
        }
        Response::json($users->setRoles($actor['user_id'], $req->paramInt('id'), $roles));
    });

    $router->add('POST', '/users/{id}/reset-password', function (Request $req) use ($auth, $users) {
        $actor = $auth->requireRoles($req, ['OWNER']);
        Response::json($users->resetPassword($actor['user_id'], $req->paramInt('id')));
    });

    // --- CATEGORIES ---
    $router->add('GET', '/categories', function (Request $req) use ($auth, $categories, $cache) {
        $auth->requireRoles($req, ['OWNER', 'CASHIER', 'WAREHOUSE']);
        $data = $cache->remember('categories:all', 300, fn() => $categories->listAll(), ['categories']);
        Cache::handleEtag($data, 0);
        Response::json($data);
    });

    $router->add('POST', '/categories', function (Request $req) use ($auth, $categories, $cache) {
        $auth->requireRoles($req, ['OWNER']);
        $res = $categories->create($req->body);
        $cache->invalidateTags(['categories', 'skus']);
        Response::json($res, 201);
    });

    $router->add('PATCH', '/categories/{id}', function (Request $req) use ($auth, $categories, $cache) {
        $auth->requireRoles($req, ['OWNER']);
        $res = $categories->update($req->paramInt('id'), $req->body);
        $cache->invalidateTags(['categories', 'skus', 'alerts']);
        Response::json($res);
    });

    // --- SKUS & PRICE CHANGES & LABELS (US-02, US-03, US-04, US-05) ---
    $router->add('GET', '/skus', function (Request $req) use ($auth, $skus) {
        $auth->requireRoles($req, ['OWNER', 'CASHIER', 'WAREHOUSE']);
        $q      = $req->queryString('q');
        $catId  = $req->queryString('category_id') !== '' ? $req->queryInt('category_id', 0) : null;
        $status = $req->queryString('status');
        $page   = $req->queryInt('page', 1);
        $size   = $req->queryInt('size', 20);
        Response::json($skus->listSkus($q, $catId, $status, $page, $size));
    });

    $router->add('GET', '/skus/by-code/{code}', function (Request $req) use ($auth, $skus) {
        $auth->requireRoles($req, ['OWNER', 'CASHIER', 'WAREHOUSE']);
        Response::json($skus->findByCode($req->params['code'] ?? ''));
    });

    $router->add('POST', '/skus', function (Request $req) use ($auth, $skus) {
        $auth->requireRoles($req, ['OWNER']);
        Response::json($skus->create($req->body), 201);
    });

    $router->add('PATCH', '/skus/{id}', function (Request $req) use ($auth, $skus) {
        $auth->requireRoles($req, ['OWNER']);
        Response::json($skus->update($req->paramInt('id'), $req->body));
    });

    $router->add('POST', '/skus/{id}/price-changes', function (Request $req) use ($auth, $prices) {
        $actor = $auth->requireRoles($req, ['OWNER']);
        if (!isset($req->body['new_price']) || !is_numeric($req->body['new_price'])) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập giá bán mới hợp lệ');
        }
        $reason = trim((string)($req->body['reason'] ?? ''));
        Response::json($prices->changePrice($actor['user_id'], $req->paramInt('id'), (int)$req->body['new_price'], $reason), 201);
    });

    $router->add('GET', '/skus/{id}/stock-movements', function (Request $req) use ($auth, $inventory) {
        $auth->requireRoles($req, ['WAREHOUSE', 'OWNER']);
        $batchId = $req->queryString('batch_id') !== '' ? $req->queryInt('batch_id', 0) : null;
        Response::json($inventory->getStockMovements($req->paramInt('id'), $batchId));
    });

    $router->add('POST', '/skus/import/preview', function (Request $req) use ($auth, $csvImport) {
        $auth->requireRoles($req, ['OWNER']);
        $content = '';
        if (isset($req->files['file']['tmp_name']) && is_uploaded_file($req->files['file']['tmp_name'])) {
            $content = (string)file_get_contents($req->files['file']['tmp_name']);
        } elseif (isset($req->body['csv_content'])) {
            $content = (string)$req->body['csv_content'];
        } else {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng tải lên tệp CSV');
        }
        Response::json($csvImport->previewFromContent($content));
    });

    $router->add('POST', '/skus/import/confirm', function (Request $req) use ($auth, $csvImport) {
        $auth->requireRoles($req, ['OWNER']);
        $importId = trim((string)($req->body['import_id'] ?? $req->body['importId'] ?? ''));
        Response::json($csvImport->confirm($importId));
    });

    $router->add('GET', '/label-reprints', function (Request $req) use ($auth, $prices) {
        $auth->requireRoles($req, ['OWNER', 'WAREHOUSE']);
        Response::json($prices->listLabelReprints($req->queryString('status')));
    });

    $router->add('POST', '/label-reprints/export', function (Request $req) use ($auth, $prices) {
        $actor = $auth->requireRoles($req, ['OWNER']);
        $ids = isset($req->body['ids']) && is_array($req->body['ids']) ? $req->body['ids'] : null;
        Response::json($prices->exportLabels($actor['user_id'], $ids));
    });

    $router->add('POST', '/label-reprints/{id}/confirm', function (Request $req) use ($auth, $prices) {
        $actor = $auth->requireRoles($req, ['WAREHOUSE']);
        Response::json($prices->confirmLabelReplaced($actor['user_id'], $req->paramInt('id')));
    });

    // --- GOODS RECEIPTS, INVENTORY & STOCK ADJUSTMENTS (US-14, US-16, US-17) ---
    $router->add('GET', '/goods-receipts', function (Request $req) use ($auth, $inventory) {
        $auth->requireRoles($req, ['WAREHOUSE', 'OWNER']);
        Response::json($inventory->listReceipts($req->queryInt('page', 1), $req->queryInt('size', 20)));
    });

    $router->add('GET', '/goods-receipts/{id}', function (Request $req) use ($auth, $inventory) {
        $auth->requireRoles($req, ['WAREHOUSE', 'OWNER']);
        Response::json($inventory->getReceiptById($req->paramInt('id')));
    });

    $router->add('POST', '/goods-receipts', function (Request $req) use ($auth, $inventory) {
        $actor = $auth->requireRoles($req, ['WAREHOUSE', 'OWNER']);
        Response::json($inventory->createReceipt($actor['user_id'], $req->body), 201);
    });

    $router->add('PATCH', '/goods-receipts/{id}', function (Request $req) use ($auth, $inventory) {
        $auth->requireRoles($req, ['WAREHOUSE', 'OWNER']);
        Response::json($inventory->updateReceipt($req->paramInt('id'), $req->body));
    });

    $router->add('POST', '/goods-receipts/{id}/confirm', function (Request $req) use ($auth, $inventory) {
        $actor = $auth->requireRoles($req, ['WAREHOUSE', 'OWNER']);
        Response::json($inventory->confirmReceipt($actor['user_id'], $req->paramInt('id')));
    });

    $router->add('GET', '/inventory', function (Request $req) use ($auth, $inventory) {
        $auth->requireRoles($req, ['OWNER', 'CASHIER', 'WAREHOUSE']);
        Response::json($inventory->getInventory(
            $req->queryString('q'),
            $req->queryInt('page', 1),
            $req->queryInt('size', 50)
        ));
    });

    $router->add('GET', '/stock-adjustments', function (Request $req) use ($auth, $adjusts) {
        $auth->requireRoles($req, ['WAREHOUSE', 'OWNER']);
        Response::json($adjusts->list($req->queryString('status')));
    });

    $router->add('POST', '/stock-adjustments', function (Request $req) use ($auth, $adjusts) {
        $actor = $auth->requireRoles($req, ['WAREHOUSE']);
        Response::json($adjusts->propose($actor['user_id'], $req->body), 201);
    });

    $router->add('POST', '/stock-adjustments/{id}/approve', function (Request $req) use ($auth, $adjusts) {
        $actor = $auth->requireRoles($req, ['OWNER']);
        $note = trim((string)($req->body['decision_note'] ?? $req->body['note'] ?? ''));
        Response::json($adjusts->approve($actor['user_id'], $req->paramInt('id'), $note));
    });

    $router->add('POST', '/stock-adjustments/{id}/reject', function (Request $req) use ($auth, $adjusts) {
        $actor = $auth->requireRoles($req, ['OWNER']);
        $note = trim((string)($req->body['decision_note'] ?? $req->body['note'] ?? ''));
        Response::json($adjusts->reject($actor['user_id'], $req->paramInt('id'), $note));
    });

    // --- SHIFTS (US-09) ---
    $router->add('POST', '/shifts/open', function (Request $req) use ($auth, $shifts) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        if (!isset($req->body['opening_cash']) || !is_numeric($req->body['opening_cash'])) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập quỹ đầu ca hợp lệ');
        }
        Response::json($shifts->openShift($actor['user_id'], (int)$req->body['opening_cash']), 201);
    });

    $router->add('GET', '/shifts/current', function (Request $req) use ($auth, $shifts) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        Response::json($shifts->getCurrentShift($actor['user_id']));
    });

    $router->add('GET', '/shifts', function (Request $req) use ($auth, $shifts) {
        $actor = $auth->requireRoles($req, ['OWNER', 'CASHIER']);
        $isOwner = in_array('OWNER', $actor['roles'], true);
        $cashierFilter = $isOwner ? null : $actor['user_id'];
        Response::json($shifts->listShifts($req->queryString('status'), $cashierFilter));
    });

    $router->add('GET', '/shifts/{id}', function (Request $req) use ($auth, $shifts) {
        $actor = $auth->requireRoles($req, ['OWNER', 'CASHIER']);
        $isOwner = in_array('OWNER', $actor['roles'], true);
        $shift = $shifts->getShiftById($req->paramInt('id'));
        if (!$isOwner && (int)$shift['cashier_id'] !== $actor['user_id']) {
            throw new ApiException(403, 'FORBIDDEN', 'Không đủ quyền');
        }
        Response::json($shift);
    });

    $router->add('POST', '/shifts/{id}/close', function (Request $req) use ($auth, $shifts, $inventory) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        if (!isset($req->body['counted_cash']) || !is_numeric($req->body['counted_cash'])) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập số tiền thực đếm hợp lệ');
        }
        $inventory->expireStaleQrPayments();
        Response::json($shifts->closeShift($actor['user_id'], $req->paramInt('id'), (int)$req->body['counted_cash']));
    });

    $router->add('POST', '/shifts/{id}/approve', function (Request $req) use ($auth, $shifts) {
        $actor = $auth->requireRoles($req, ['OWNER']);
        $note = trim((string)($req->body['note'] ?? ''));
        Response::json($shifts->approveShift($actor['user_id'], $req->paramInt('id'), $note));
    });

    // --- SALES, POS & QR PAYMENTS (US-07, US-08, US-10, US-11, US-12, US-13, US-15) ---
    $router->add('GET', '/orders', function (Request $req) use ($auth, $sales) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        $isOwner = in_array('OWNER', $actor['roles'], true);
        $shiftId = $req->queryString('shift_id') !== '' ? $req->queryInt('shift_id', 0) : null;
        Response::json($sales->listOrders($shiftId, $actor['user_id'], $isOwner));
    });

    $router->add('POST', '/orders', function (Request $req) use ($auth, $sales) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        Response::json($sales->createOrder($actor['user_id']), 201);
    });

    $router->add('GET', '/orders/{id}', function (Request $req) use ($auth, $sales) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        if (!in_array('OWNER', $actor['roles'], true)) {
            $sales->assertAccess($req->paramInt('id'), $actor['user_id'], true);
        }
        Response::json($sales->getOrder($req->paramInt('id')));
    });

    $router->add('POST', '/orders/{id}/items', function (Request $req) use ($auth, $sales) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        Response::json($sales->addItem($req->paramInt('id'), $req->body, $actor['user_id']));
    });

    $router->add('PATCH', '/orders/{id}/items/{itemId}', function (Request $req) use ($auth, $sales) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        if (!isset($req->body['quantity']) || !is_numeric($req->body['quantity'])) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Số lượng không hợp lệ');
        }
        Response::json($sales->updateItem($req->paramInt('id'), $req->paramInt('itemId'), (int)$req->body['quantity'], $actor['user_id']));
    });

    $router->add('DELETE', '/orders/{id}/items/{itemId}', function (Request $req) use ($auth, $sales) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        Response::json($sales->deleteItem($req->paramInt('id'), $req->paramInt('itemId'), $actor['user_id']));
    });

    $router->add('PATCH', '/orders/{id}/discount', function (Request $req) use ($auth, $sales) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        if (!is_int($req->body['discount_amount'] ?? null) || !is_int($req->body['expected_total'] ?? null)) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Tiền giảm và tổng tiền phải là số nguyên đồng');
        }
        Response::json($sales->setDiscount($actor['user_id'], $req->paramInt('id'),
            $req->body['discount_amount'], $req->body['expected_total']));
    });

    $router->add('POST', '/orders/{id}/cancel', function (Request $req) use ($auth, $sales) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        $isOwner = in_array('OWNER', $actor['roles'], true);
        $reason = trim((string)($req->body['reason'] ?? ''));
        Response::json($sales->cancelOrder($req->paramInt('id'), $actor['user_id'], $isOwner, $reason));
    });

    $router->add('POST', '/orders/{id}/payments/cash', function (Request $req) use ($auth, $sales) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        if (!isset($req->body['cash_given']) || !is_numeric($req->body['cash_given'])) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập số tiền khách đưa');
        }
        Response::json($sales->payCash($actor['user_id'], $req->paramInt('id'), (int)$req->body['cash_given'], null,
            isset($req->body['expected_total']) ? (int)$req->body['expected_total'] : null));
    });

    $router->add('POST', '/orders/{id}/payments/qr', function (Request $req) use ($auth, $payments) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        Response::json($payments->createQrPayment($actor['user_id'], $req->paramInt('id'),
            isset($req->body['expected_total']) ? (int)$req->body['expected_total'] : null), 201);
    });

    $router->add('POST', '/payments/{id}/cancel', function (Request $req) use ($auth, $payments) {
        $actor = $auth->requireRoles($req, SalesService::POS_ROLES);
        Response::json($payments->cancelQrPayment($actor['user_id'], $req->paramInt('id')));
    });

    $router->add('POST', '/payments/{id}/manual-confirm', function (Request $req) use ($auth, $payments) {
        $actor = $auth->requireRoles($req, ['OWNER']);
        $bankTxnId = trim((string)($req->body['bank_txn_id'] ?? ''));
        $note = trim((string)($req->body['note'] ?? ''));
        Response::json($payments->manualConfirm($actor['user_id'], $req->paramInt('id'), $bankTxnId, $note));
    });

    // --- WEBHOOK & QR EXCEPTIONS (US-11, US-12) ---
    $router->add('POST', '/webhooks/payment', function (Request $req) use ($payments) {
        $sig = $req->header('X-Webhook-Signature');
        Response::json($payments->handleWebhook($req->rawBody, $sig));
    });

    $router->add('GET', '/qr-exceptions', function (Request $req) use ($auth, $payments) {
        $auth->requireRoles($req, ['OWNER']);
        Response::json($payments->listQrExceptions());
    });

    $router->add('POST', '/webhook-events/{id}/resolve', function (Request $req) use ($auth, $payments) {
        $actor = $auth->requireRoles($req, ['OWNER']);
        $note = trim((string)($req->body['note'] ?? $req->body['resolution_note'] ?? ''));
        Response::json($payments->resolveWebhookEvent($actor['user_id'], $req->paramInt('id'), $note));
    });

    // --- ALERTS, DASHBOARD, REPORTS & AUDIT LOGS (US-18, US-19, US-20, US-21, US-22) ---
    $router->add('GET', '/alerts', function (Request $req) use ($auth, $reports) {
        $auth->requireRoles($req, ['WAREHOUSE', 'OWNER']);
        Response::json($reports->getAlerts());
    });

    $router->add('GET', '/dashboard/summary', function (Request $req) use ($auth, $reports) {
        $auth->requireRoles($req, ['OWNER']);
        Response::json($reports->getDashboardSummary());
    });

    $router->add('GET', '/reports/revenue', function (Request $req) use ($auth, $reports) {
        $auth->requireRoles($req, ['OWNER']);
        $data = $reports->getRevenueReport(
            $req->queryString('from'),
            $req->queryString('to'),
            $req->queryString('group', 'day')
        );
        if (strtolower($req->queryString('format')) === 'csv') {
            $rows = array_map(fn($r) => [
                $r['period'], $r['order_count'], $r['cash_total'], $r['qr_total'], $r['grand_total'],
            ], $data['items']);
            AlertAndReportService::sendCsvDownload(
                "bao_cao_doanh_thu_{$data['from']}_{$data['to']}.csv",
                ['Kỳ báo cáo', 'Số đơn', 'Tiền mặt (đ)', 'QR (đ)', 'Tổng doanh thu (đ)'],
                $rows
            );
        }
        Response::json($data);
    });

    $router->add('GET', '/reports/qr-reconciliation', function (Request $req) use ($auth, $reports) {
        $auth->requireRoles($req, ['OWNER']);
        $data = $reports->getQrReconciliationReport(
            $req->queryString('from'),
            $req->queryString('to')
        );
        if (strtolower($req->queryString('format')) === 'csv') {
            $rows = array_map(fn($r) => [
                $r['ref_code'], $r['amount'], $r['payment_status'], $r['order_status'], $r['confirm_method'] ?? '', $r['bank_txn_id'] ?? '', $r['paid_at'] ?? '',
            ], $data['items']);
            AlertAndReportService::sendCsvDownload(
                "doi_soat_qr_{$data['from']}_{$data['to']}.csv",
                ['Mã đơn', 'Số tiền (đ)', 'TT Thanh toán', 'TT Đơn', 'Phương thức xác nhận', 'Mã GD ngân hàng', 'Thời điểm thanh toán'],
                $rows
            );
        }
        Response::json($data);
    });

    $router->add('GET', '/reports/inventory', function (Request $req) use ($auth, $reports) {
        $auth->requireRoles($req, ['OWNER']);
        $data = $reports->getInventoryAndLossReport(
            $req->queryString('from'),
            $req->queryString('to')
        );
        if (strtolower($req->queryString('format')) === 'csv') {
            $rows = array_map(fn($r) => [
                $r['adjustment_id'], $r['internal_code'], $r['sku_name'], $r['unit'], $r['expiry_date'] ?? '', $r['reason_type'], $r['loss_qty'], $r['reason_note'], $r['approved_by_name'] ?? '', $r['decided_at'] ?? '',
            ], $data['items']);
            AlertAndReportService::sendCsvDownload(
                "bao_cao_hao_hut_{$data['from']}_{$data['to']}.csv",
                ['Mã phiếu', 'Mã nội bộ', 'Tên sản phẩm', 'ĐVT', 'HSD', 'Loại hao hụt', 'SL hao hụt', 'Lý do', 'Người duyệt', 'Thời điểm duyệt'],
                $rows
            );
        }
        Response::json($data);
    });

    $router->add('GET', '/audit-logs', function (Request $req) use ($auth, $reports) {
        $auth->requireRoles($req, ['OWNER']);
        $userId = $req->queryString('user_id') !== '' ? $req->queryInt('user_id', 0) : null;
        Response::json($reports->listAuditLogs(
            $userId,
            $req->queryString('action'),
            $req->queryString('from'),
            $req->queryString('to'),
            $req->queryInt('page', 1),
            $req->queryInt('size', 30)
        ));
    });

    $router->dispatch(Request::fromGlobals());
} catch (ApiException $e) {
    Response::error($e->statusCode, $e->errorCode, $e->getMessage(), $e->details);
} catch (Throwable $e) {
    error_log('[taphoa-api] ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    Response::error(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống, vui lòng thử lại sau');
}
