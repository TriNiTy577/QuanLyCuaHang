-- Migration runner applies once, existing orders keep their amounts.
ALTER TABLE sales_order
    ADD COLUMN discount_amount BIGINT NOT NULL DEFAULT 0 AFTER total_amount,
    ADD CONSTRAINT chk_order_discount CHECK (discount_amount >= 0);
