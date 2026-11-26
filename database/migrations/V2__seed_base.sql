-- =============================================================================
-- V2__seed_base.sql
-- Dữ liệu nền: 3 vai trò, tài khoản Chủ cửa hàng đầu tiên, 8 nhóm hàng
-- Mật khẩu mặc định của owner: Owner@123 (BCrypt cost 10)
-- =============================================================================

SET NAMES utf8mb4;
SET time_zone = '+07:00';

INSERT INTO role (role_id, role_code, role_name) VALUES
    (1, 'OWNER',     'Chủ cửa hàng'),
    (2, 'CASHIER',   'Thu ngân'),
    (3, 'WAREHOUSE', 'Nhân viên kho');

-- Tài khoản Chủ cửa hàng đầu tiên (username: owner, password: Owner@123)
INSERT INTO user_account (user_id, username, password_hash, full_name, status) VALUES
    (1, 'owner', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Nguyễn Văn Chủ', 'ACTIVE');

INSERT INTO user_role (user_id, role_id) VALUES (1, 1);

-- 8 nhóm hàng mặc định của cửa hàng tạp hóa
INSERT INTO category (category_id, category_name, min_stock_default, near_expiry_days) VALUES
    (1, 'Mì & Thực phẩm khô',      20, 14),
    (2, 'Nước giải khát',          24, 14),
    (3, 'Sữa & Chế phẩm từ sữa',   15,  7),
    (4, 'Gia vị & Dầu ăn',         10, 30),
    (5, 'Bánh kẹo & Đồ ăn vặt',    15, 14),
    (6, 'Hóa mỹ phẩm',             10, 30),
    (7, 'Đồ gia dụng nhỏ',          5,  0),
    (8, 'Rau củ & Thực phẩm tươi', 10,  3);
