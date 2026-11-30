<?php
declare(strict_types=1);

/**
 * Front Controller cho REST API /api/v1/* (chạy trên XAMPP Apache + PHP 8.0)
 */

date_default_timezone_set('Asia/Ho_Chi_Minh');

// Autoloader PSR-4 đơn giản cho namespace App\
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
use App\Catalog\SkuService;
use App\Common\ApiException;
use App\Common\Database;
use App\Common\Env;
use App\Common\Jwt;
use App\Common\Request;
use App\Common\Response;
use App\Common\Router;
use App\Inventory\InventoryService;
use App\Sales\SalesService;
use App\Shift\ShiftService;
use App\User\UserService;

Env::load(dirname(__DIR__, 2) . '/.env');

// Cho phép CORS khi phát triển bằng Vite dev server (cùng host)
if (isset($_SERVER['HTTP_ORIGIN']) && str_starts_with($_SERVER['HTTP_ORIGIN'], 'http://localhost')) {
    header('Access-Control-Allow-Origin: ' . $_SERVER['HTTP_ORIGIN']);
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

try {
    $pdo       = Database::connect();
    $audit     = new AuditService($pdo);
    $auth      = new AuthService($pdo, $audit);
    $users     = new UserService($pdo, $audit);
    $categories = new CategoryService($pdo);
    $skus      = new SkuService($pdo);
    $csvImport = new CsvImportService($pdo);
    $inventory = new InventoryService($pdo);
    $shifts    = new ShiftService($pdo, $audit);
    $sales     = new SalesService($pdo, $inventory);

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
    $router->add('GET', '/categories', function (Request $req) use ($auth, $categories) {
        $auth->requireRoles($req, ['OWNER', 'CASHIER', 'WAREHOUSE']);
        Response::json($categories->listAll());
    });

    $router->add('POST', '/categories', function (Request $req) use ($auth, $categories) {
        $auth->requireRoles($req, ['OWNER']);
        Response::json($categories->create($req->body), 201);
    });

    $router->add('PATCH', '/categories/{id}', function (Request $req) use ($auth, $categories) {
        $auth->requireRoles($req, ['OWNER']);
        Response::json($categories->update($req->paramInt('id'), $req->body));
    });

    // --- SKUS (US-02 & US-03) ---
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

    // --- GOODS RECEIPTS & INVENTORY (US-14) ---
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

    // --- SHIFTS (US-09) ---
    $router->add('POST', '/shifts/open', function (Request $req) use ($auth, $shifts) {
        $actor = $auth->requireRoles($req, ['CASHIER']);
        if (!isset($req->body['opening_cash']) || !is_numeric($req->body['opening_cash'])) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập quỹ đầu ca hợp lệ');
        }
        Response::json($shifts->openShift($actor['user_id'], (int)$req->body['opening_cash']), 201);
    });

    $router->add('GET', '/shifts/current', function (Request $req) use ($auth, $shifts) {
        $actor = $auth->requireRoles($req, ['CASHIER']);
        Response::json($shifts->getCurrentShift($actor['user_id']));
    });

    $router->add('GET', '/shifts', function (Request $req) use ($auth, $shifts) {
        $actor = $auth->requireRoles($req, ['OWNER', 'CASHIER']);
        $isOwner = in_array('OWNER', $actor['roles'], true);
        $cashierFilter = $isOwner ? null : $actor['user_id'];
        Response::json($shifts->listShifts($req->queryString('status'), $cashierFilter));
    });

    $router->add('POST', '/shifts/{id}/close', function (Request $req) use ($auth, $shifts) {
        $actor = $auth->requireRoles($req, ['CASHIER']);
        if (!isset($req->body['counted_cash']) || !is_numeric($req->body['counted_cash'])) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập số tiền thực đếm hợp lệ');
        }
        $isOwner = in_array('OWNER', $actor['roles'], true);
        Response::json($shifts->closeShift($actor['user_id'], $req->paramInt('id'), (int)$req->body['counted_cash'], $isOwner));
    });

    $router->add('POST', '/shifts/{id}/approve', function (Request $req) use ($auth, $shifts) {
        $actor = $auth->requireRoles($req, ['OWNER']);
        $note = trim((string)($req->body['note'] ?? ''));
        Response::json($shifts->approveShift($actor['user_id'], $req->paramInt('id'), $note));
    });

    $router->add('GET', '/shifts/{id}', function (Request $req) use ($auth, $shifts) {
        $actor = $auth->requireRoles($req, ['OWNER', 'CASHIER']);
        $isOwner = in_array('OWNER', $actor['roles'], true);
        // Owner can view any shift, Cashier can only view their own shifts
        $shift = $shifts->getShiftById($req->paramInt('id'));
        if (!$isOwner && (int)$shift['cashier_id'] !== $actor['user_id']) {
            throw new ApiException(403, 'FORBIDDEN', 'Không đủ quyền xem ca làm việc này');
        }
        Response::json($shift);
    });

    // --- SALES & POS (US-07, US-08, US-15) ---
    $router->add('POST', '/orders', function (Request $req) use ($auth, $sales) {
        $actor = $auth->requireRoles($req, ['CASHIER']);
        Response::json($sales->createOrder($actor['user_id']), 201);
    });

    $router->add('GET', '/orders/{id}', function (Request $req) use ($auth, $sales) {
        $auth->requireRoles($req, ['CASHIER', 'OWNER']);
        Response::json($sales->getOrder($req->paramInt('id')));
    });

    $router->add('POST', '/orders/{id}/items', function (Request $req) use ($auth, $sales) {
        $auth->requireRoles($req, ['CASHIER']);
        Response::json($sales->addItem($req->paramInt('id'), $req->body));
    });

    $router->add('PATCH', '/orders/{id}/items/{itemId}', function (Request $req) use ($auth, $sales) {
        $auth->requireRoles($req, ['CASHIER']);
        if (!isset($req->body['quantity']) || !is_numeric($req->body['quantity'])) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Số lượng không hợp lệ');
        }
        Response::json($sales->updateItem($req->paramInt('id'), $req->paramInt('itemId'), (int)$req->body['quantity']));
    });

    $router->add('DELETE', '/orders/{id}/items/{itemId}', function (Request $req) use ($auth, $sales) {
        $auth->requireRoles($req, ['CASHIER']);
        Response::json($sales->deleteItem($req->paramInt('id'), $req->paramInt('itemId')));
    });

    $router->add('POST', '/orders/{id}/cancel', function (Request $req) use ($auth, $sales) {
        $auth->requireRoles($req, ['CASHIER']);
        Response::json($sales->cancelOrder($req->paramInt('id')));
    });

    $router->add('POST', '/orders/{id}/payments/cash', function (Request $req) use ($auth, $sales) {
        $actor = $auth->requireRoles($req, ['CASHIER']);
        if (!isset($req->body['cash_given']) || !is_numeric($req->body['cash_given'])) {
            throw new ApiException(400, 'VALIDATION_ERROR', 'Vui lòng nhập số tiền khách đưa');
        }
        Response::json($sales->payCash($actor['user_id'], $req->paramInt('id'), (int)$req->body['cash_given']));
    });

    $router->dispatch(Request::fromGlobals());
} catch (ApiException $e) {
    Response::error($e->statusCode, $e->errorCode, $e->getMessage(), $e->details);
} catch (Throwable $e) {
    error_log('[taphoa-api] ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    Response::error(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống, vui lòng thử lại sau');
}
