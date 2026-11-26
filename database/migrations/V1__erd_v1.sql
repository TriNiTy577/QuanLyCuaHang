-- =============================================================================
-- V1__erd_v1.sql
-- Hệ thống quản lý cửa hàng tạp hóa (ERD v1 - Đầy đủ 19 thực thể)
-- Tương thích MariaDB 10.4+ (XAMPP) / MySQL 8.0+ (InnoDB, utf8mb4)
-- =============================================================================

SET NAMES utf8mb4;
SET time_zone = '+07:00';

-- 1. ROLE
CREATE TABLE role (
    role_id   BIGINT       NOT NULL AUTO_INCREMENT,
    role_code VARCHAR(20)  NOT NULL,
    role_name VARCHAR(50)  NOT NULL,
    PRIMARY KEY (role_id),
    UNIQUE KEY uk_role_code (role_code),
    CONSTRAINT chk_role_code CHECK (role_code IN ('OWNER', 'CASHIER', 'WAREHOUSE'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. USER_ACCOUNT
CREATE TABLE user_account (
    user_id       BIGINT       NOT NULL AUTO_INCREMENT,
    username      VARCHAR(50)  NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name     VARCHAR(100) NOT NULL,
    status        VARCHAR(10)  NOT NULL DEFAULT 'ACTIVE',
    created_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (user_id),
    UNIQUE KEY uk_user_username (username),
    CONSTRAINT chk_user_status CHECK (status IN ('ACTIVE', 'LOCKED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. USER_ROLE
CREATE TABLE user_role (
    user_id     BIGINT      NOT NULL,
    role_id     BIGINT      NOT NULL,
    assigned_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (user_id, role_id),
    CONSTRAINT fk_user_role_user FOREIGN KEY (user_id) REFERENCES user_account (user_id) ON DELETE CASCADE,
    CONSTRAINT fk_user_role_role FOREIGN KEY (role_id) REFERENCES role (role_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. CATEGORY
CREATE TABLE category (
    category_id       BIGINT       NOT NULL AUTO_INCREMENT,
    category_name     VARCHAR(100) NOT NULL,
    min_stock_default INT          NOT NULL DEFAULT 0,
    near_expiry_days  INT          NOT NULL DEFAULT 7,
    PRIMARY KEY (category_id),
    UNIQUE KEY uk_category_name (category_name),
    CONSTRAINT chk_cat_min_stock CHECK (min_stock_default >= 0),
    CONSTRAINT chk_cat_near_expiry CHECK (near_expiry_days >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. SKU
CREATE TABLE sku (
    sku_id        BIGINT       NOT NULL AUTO_INCREMENT,
    category_id   BIGINT       NOT NULL,
    barcode       VARCHAR(30)  NULL,
    internal_code VARCHAR(30)  NOT NULL,
    sku_name      VARCHAR(200) NOT NULL,
    unit          VARCHAR(20)  NOT NULL,
    price         BIGINT       NOT NULL,
    has_expiry    TINYINT(1)   NOT NULL DEFAULT 0,
    min_stock     INT          NULL,
    status        VARCHAR(15)  NOT NULL DEFAULT 'ACTIVE',
    created_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (sku_id),
    UNIQUE KEY uk_sku_barcode (barcode),
    UNIQUE KEY uk_sku_internal_code (internal_code),
    KEY idx_sku_category (category_id),
    KEY idx_sku_status (status),
    CONSTRAINT fk_sku_category FOREIGN KEY (category_id) REFERENCES category (category_id) ON DELETE RESTRICT,
    CONSTRAINT chk_sku_price CHECK (price >= 0),
    CONSTRAINT chk_sku_min_stock CHECK (min_stock IS NULL OR min_stock >= 0),
    CONSTRAINT chk_sku_status CHECK (status IN ('ACTIVE', 'DISCONTINUED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. PRICE_CHANGE
CREATE TABLE price_change (
    price_change_id BIGINT      NOT NULL AUTO_INCREMENT,
    sku_id          BIGINT      NOT NULL,
    old_price       BIGINT      NOT NULL,
    new_price       BIGINT      NOT NULL,
    changed_by      BIGINT      NOT NULL,
    changed_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    label_status    VARCHAR(10) NOT NULL DEFAULT 'PENDING',
    exported_at     DATETIME(3) NULL,
    confirmed_by    BIGINT      NULL,
    confirmed_at    DATETIME(3) NULL,
    PRIMARY KEY (price_change_id),
    KEY idx_price_change_sku (sku_id),
    CONSTRAINT fk_pc_sku FOREIGN KEY (sku_id) REFERENCES sku (sku_id) ON DELETE RESTRICT,
    CONSTRAINT fk_pc_changed_by FOREIGN KEY (changed_by) REFERENCES user_account (user_id) ON DELETE RESTRICT,
    CONSTRAINT fk_pc_confirmed_by FOREIGN KEY (confirmed_by) REFERENCES user_account (user_id) ON DELETE RESTRICT,
    CONSTRAINT chk_pc_old_price CHECK (old_price >= 0),
    CONSTRAINT chk_pc_new_price CHECK (new_price >= 0 AND new_price <> old_price),
    CONSTRAINT chk_pc_label_status CHECK (label_status IN ('PENDING', 'EXPORTED', 'CONFIRMED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. AUDIT_LOG (chỉ ghi thêm - append-only)
CREATE TABLE audit_log (
    log_id      BIGINT       NOT NULL AUTO_INCREMENT,
    user_id     BIGINT       NULL,
    action      VARCHAR(50)  NOT NULL,
    entity_type VARCHAR(50)  NOT NULL,
    entity_id   BIGINT       NULL,
    old_value   JSON         NULL,
    new_value   JSON         NULL,
    reason      VARCHAR(255) NULL,
    created_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (log_id),
    KEY idx_audit_action_time (action, created_at),
    KEY idx_audit_user (user_id),
    CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES user_account (user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. SHIFT
CREATE TABLE shift (
    shift_id        BIGINT      NOT NULL AUTO_INCREMENT,
    cashier_id      BIGINT      NOT NULL,
    open_cashier_id BIGINT      AS (IF(status = 'OPEN', cashier_id, NULL)) PERSISTENT,
    opened_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    opening_cash    BIGINT      NOT NULL,
    closed_at       DATETIME(3) NULL,
    expected_cash   BIGINT      NULL,
    counted_cash    BIGINT      NULL,
    variance        BIGINT      NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    approved_by     BIGINT      NULL,
    approved_at     DATETIME(3) NULL,
    PRIMARY KEY (shift_id),
    UNIQUE KEY uk_shift_open_cashier (open_cashier_id),
    KEY idx_shift_status (status),
    KEY idx_shift_cashier (cashier_id),
    CONSTRAINT fk_shift_cashier FOREIGN KEY (cashier_id) REFERENCES user_account (user_id) ON DELETE RESTRICT,
    CONSTRAINT fk_shift_approved_by FOREIGN KEY (approved_by) REFERENCES user_account (user_id) ON DELETE RESTRICT,
    CONSTRAINT chk_shift_opening_cash CHECK (opening_cash >= 0),
    CONSTRAINT chk_shift_counted_cash CHECK (counted_cash IS NULL OR counted_cash >= 0),
    CONSTRAINT chk_shift_status CHECK (status IN ('OPEN', 'PENDING_APPROVAL', 'CLOSED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. SALES_ORDER
CREATE TABLE sales_order (
    order_id     BIGINT      NOT NULL AUTO_INCREMENT,
    ref_code     VARCHAR(30) NOT NULL,
    shift_id     BIGINT      NOT NULL,
    status       VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    total_amount BIGINT      NOT NULL DEFAULT 0,
    created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    paid_at      DATETIME(3) NULL,
    PRIMARY KEY (order_id),
    UNIQUE KEY uk_order_ref_code (ref_code),
    KEY idx_order_shift_status (shift_id, status),
    CONSTRAINT fk_order_shift FOREIGN KEY (shift_id) REFERENCES shift (shift_id) ON DELETE RESTRICT,
    CONSTRAINT chk_order_total CHECK (total_amount >= 0),
    CONSTRAINT chk_order_status CHECK (status IN ('DRAFT', 'AWAITING_QR', 'PENDING_REVIEW', 'PAID', 'CANCELLED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. ORDER_ITEM
CREATE TABLE order_item (
    order_item_id BIGINT NOT NULL AUTO_INCREMENT,
    order_id      BIGINT NOT NULL,
    sku_id        BIGINT NOT NULL,
    quantity      INT    NOT NULL,
    unit_price    BIGINT NOT NULL,
    PRIMARY KEY (order_item_id),
    UNIQUE KEY uk_order_item_order_sku (order_id, sku_id),
    KEY idx_order_item_sku (sku_id),
    CONSTRAINT fk_oi_order FOREIGN KEY (order_id) REFERENCES sales_order (order_id) ON DELETE CASCADE,
    CONSTRAINT fk_oi_sku FOREIGN KEY (sku_id) REFERENCES sku (sku_id) ON DELETE RESTRICT,
    CONSTRAINT chk_oi_quantity CHECK (quantity > 0),
    CONSTRAINT chk_oi_unit_price CHECK (unit_price >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. PAYMENT
CREATE TABLE payment (
    payment_id       BIGINT      NOT NULL AUTO_INCREMENT,
    order_id         BIGINT      NOT NULL,
    success_order_id BIGINT      AS (IF(status = 'SUCCESS', order_id, NULL)) PERSISTENT,
    method           VARCHAR(10) NOT NULL,
    amount           BIGINT      NOT NULL,
    status           VARCHAR(10) NOT NULL DEFAULT 'PENDING',
    created_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    paid_at          DATETIME(3) NULL,
    PRIMARY KEY (payment_id),
    UNIQUE KEY uk_payment_success_order (success_order_id),
    KEY idx_payment_order (order_id),
    CONSTRAINT fk_payment_order FOREIGN KEY (order_id) REFERENCES sales_order (order_id) ON DELETE RESTRICT,
    CONSTRAINT chk_payment_method CHECK (method IN ('CASH', 'QR')),
    CONSTRAINT chk_payment_amount CHECK (amount > 0),
    CONSTRAINT chk_payment_status CHECK (status IN ('PENDING', 'SUCCESS', 'CANCELLED', 'EXPIRED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. CASH_PAYMENT
CREATE TABLE cash_payment (
    payment_id    BIGINT NOT NULL,
    cash_given    BIGINT NOT NULL,
    change_amount BIGINT NOT NULL,
    PRIMARY KEY (payment_id),
    CONSTRAINT fk_cash_payment FOREIGN KEY (payment_id) REFERENCES payment (payment_id) ON DELETE CASCADE,
    CONSTRAINT chk_cash_given CHECK (cash_given >= 0),
    CONSTRAINT chk_cash_change CHECK (change_amount >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. QR_PAYMENT
CREATE TABLE qr_payment (
    payment_id     BIGINT       NOT NULL,
    qr_content     VARCHAR(500) NOT NULL,
    expires_at     DATETIME(3)  NOT NULL,
    bank_txn_id    VARCHAR(64)  NULL,
    confirm_method VARCHAR(10)  NULL,
    confirmed_by   BIGINT       NULL,
    PRIMARY KEY (payment_id),
    UNIQUE KEY uk_qr_bank_txn_id (bank_txn_id),
    CONSTRAINT fk_qr_payment FOREIGN KEY (payment_id) REFERENCES payment (payment_id) ON DELETE CASCADE,
    CONSTRAINT fk_qr_confirmed_by FOREIGN KEY (confirmed_by) REFERENCES user_account (user_id) ON DELETE RESTRICT,
    CONSTRAINT chk_qr_confirm_method CHECK (confirm_method IS NULL OR confirm_method IN ('WEBHOOK', 'MANUAL'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. WEBHOOK_EVENT
CREATE TABLE webhook_event (
    event_id           BIGINT       NOT NULL AUTO_INCREMENT,
    bank_txn_id        VARCHAR(64)  NOT NULL,
    qr_payment_id      BIGINT       NULL,
    order_ref_received VARCHAR(100) NULL,
    amount             BIGINT       NOT NULL,
    received_at        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    match_status       VARCHAR(20)  NOT NULL,
    resolved_by        BIGINT       NULL,
    resolved_at        DATETIME(3)  NULL,
    resolution_note    VARCHAR(255) NULL,
    PRIMARY KEY (event_id),
    UNIQUE KEY uk_webhook_bank_txn_id (bank_txn_id),
    CONSTRAINT fk_webhook_qr_payment FOREIGN KEY (qr_payment_id) REFERENCES qr_payment (payment_id) ON DELETE RESTRICT,
    CONSTRAINT fk_webhook_resolved_by FOREIGN KEY (resolved_by) REFERENCES user_account (user_id) ON DELETE RESTRICT,
    CONSTRAINT chk_webhook_amount CHECK (amount > 0),
    CONSTRAINT chk_webhook_match_status CHECK (match_status IN ('MATCHED', 'AMOUNT_MISMATCH', 'LATE', 'UNMATCHED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. BATCH
CREATE TABLE batch (
    batch_id         BIGINT      NOT NULL AUTO_INCREMENT,
    sku_id           BIGINT      NOT NULL,
    no_expiry_sku_id BIGINT      AS (IF(expiry_date IS NULL, sku_id, NULL)) PERSISTENT,
    expiry_date      DATE        NULL,
    qty_on_hand      INT         NOT NULL DEFAULT 0,
    version          INT         NOT NULL DEFAULT 0,
    created_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (batch_id),
    UNIQUE KEY uk_batch_no_expiry_sku (no_expiry_sku_id),
    KEY idx_batch_sku_expiry (sku_id, expiry_date),
    CONSTRAINT fk_batch_sku FOREIGN KEY (sku_id) REFERENCES sku (sku_id) ON DELETE RESTRICT,
    CONSTRAINT chk_batch_qty CHECK (qty_on_hand >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. GOODS_RECEIPT
CREATE TABLE goods_receipt (
    receipt_id       BIGINT      NOT NULL AUTO_INCREMENT,
    delivery_note_no VARCHAR(50) NOT NULL,
    status           VARCHAR(10) NOT NULL DEFAULT 'DRAFT',
    created_by       BIGINT      NOT NULL,
    created_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    confirmed_at     DATETIME(3) NULL,
    PRIMARY KEY (receipt_id),
    UNIQUE KEY uk_gr_delivery_note_no (delivery_note_no),
    CONSTRAINT fk_gr_created_by FOREIGN KEY (created_by) REFERENCES user_account (user_id) ON DELETE RESTRICT,
    CONSTRAINT chk_gr_status CHECK (status IN ('DRAFT', 'CONFIRMED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. GOODS_RECEIPT_LINE
CREATE TABLE goods_receipt_line (
    line_id     BIGINT NOT NULL AUTO_INCREMENT,
    receipt_id  BIGINT NOT NULL,
    sku_id      BIGINT NOT NULL,
    batch_id    BIGINT NULL,
    quantity    INT    NOT NULL,
    expiry_date DATE   NULL,
    PRIMARY KEY (line_id),
    KEY idx_grl_receipt (receipt_id),
    KEY idx_grl_sku (sku_id),
    CONSTRAINT fk_grl_receipt FOREIGN KEY (receipt_id) REFERENCES goods_receipt (receipt_id) ON DELETE CASCADE,
    CONSTRAINT fk_grl_sku FOREIGN KEY (sku_id) REFERENCES sku (sku_id) ON DELETE RESTRICT,
    CONSTRAINT fk_grl_batch FOREIGN KEY (batch_id) REFERENCES batch (batch_id) ON DELETE RESTRICT,
    CONSTRAINT chk_grl_quantity CHECK (quantity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. STOCK_ADJUSTMENT
CREATE TABLE stock_adjustment (
    adjustment_id BIGINT       NOT NULL AUTO_INCREMENT,
    batch_id      BIGINT       NOT NULL,
    qty_diff      INT          NOT NULL,
    reason_type   VARCHAR(15)  NOT NULL,
    reason_note   VARCHAR(255) NOT NULL,
    status        VARCHAR(10)  NOT NULL DEFAULT 'PENDING',
    proposed_by   BIGINT       NOT NULL,
    proposed_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    decided_by    BIGINT       NULL,
    decided_at    DATETIME(3)  NULL,
    decision_note VARCHAR(255) NULL,
    PRIMARY KEY (adjustment_id),
    KEY idx_sa_status (status),
    CONSTRAINT fk_sa_batch FOREIGN KEY (batch_id) REFERENCES batch (batch_id) ON DELETE RESTRICT,
    CONSTRAINT fk_sa_proposed_by FOREIGN KEY (proposed_by) REFERENCES user_account (user_id) ON DELETE RESTRICT,
    CONSTRAINT fk_sa_decided_by FOREIGN KEY (decided_by) REFERENCES user_account (user_id) ON DELETE RESTRICT,
    CONSTRAINT chk_sa_qty_diff CHECK (qty_diff <> 0),
    CONSTRAINT chk_sa_reason_type CHECK (reason_type IN ('STOCKTAKE', 'EXPIRED', 'DAMAGED')),
    CONSTRAINT chk_sa_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 19. STOCK_MOVEMENT
CREATE TABLE stock_movement (
    movement_id     BIGINT      NOT NULL AUTO_INCREMENT,
    batch_id        BIGINT      NOT NULL,
    movement_type   VARCHAR(10) NOT NULL,
    qty_change      INT         NOT NULL,
    receipt_line_id BIGINT      NULL,
    order_item_id   BIGINT      NULL,
    adjustment_id   BIGINT      NULL,
    created_by      BIGINT      NULL,
    created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (movement_id),
    UNIQUE KEY uk_sm_receipt_line (receipt_line_id),
    UNIQUE KEY uk_sm_adjustment (adjustment_id),
    KEY idx_sm_batch_time (batch_id, created_at),
    KEY idx_sm_order_item (order_item_id),
    CONSTRAINT fk_sm_batch FOREIGN KEY (batch_id) REFERENCES batch (batch_id) ON DELETE RESTRICT,
    CONSTRAINT fk_sm_receipt_line FOREIGN KEY (receipt_line_id) REFERENCES goods_receipt_line (line_id) ON DELETE RESTRICT,
    CONSTRAINT fk_sm_order_item FOREIGN KEY (order_item_id) REFERENCES order_item (order_item_id) ON DELETE RESTRICT,
    CONSTRAINT fk_sm_adjustment FOREIGN KEY (adjustment_id) REFERENCES stock_adjustment (adjustment_id) ON DELETE RESTRICT,
    CONSTRAINT fk_sm_created_by FOREIGN KEY (created_by) REFERENCES user_account (user_id) ON DELETE RESTRICT,
    CONSTRAINT chk_sm_type CHECK (movement_type IN ('RECEIPT', 'SALE', 'ADJUST')),
    CONSTRAINT chk_sm_qty_nonzero CHECK (qty_change <> 0),
    CONSTRAINT chk_sm_ref_match CHECK (
        (movement_type = 'RECEIPT' AND receipt_line_id IS NOT NULL AND order_item_id IS NULL AND adjustment_id IS NULL AND qty_change > 0) OR
        (movement_type = 'SALE'    AND receipt_line_id IS NULL AND order_item_id IS NOT NULL AND adjustment_id IS NULL AND qty_change < 0) OR
        (movement_type = 'ADJUST'  AND receipt_line_id IS NULL AND order_item_id IS NULL AND adjustment_id IS NOT NULL)
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Triggers chặn UPDATE và DELETE trên bảng audit_log (BR-10)
CREATE TRIGGER trg_audit_log_no_update
BEFORE UPDATE ON audit_log
FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'AUDIT_LOG is append-only: UPDATE is forbidden';

CREATE TRIGGER trg_audit_log_no_delete
BEFORE DELETE ON audit_log
FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'AUDIT_LOG is append-only: DELETE is forbidden';
