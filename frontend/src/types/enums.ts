export type Role = 'OWNER' | 'CASHIER' | 'WAREHOUSE';

export type UserStatus = 'ACTIVE' | 'LOCKED';

export type GoodsReceiptStatus = 'DRAFT' | 'CONFIRMED';

export type ShiftStatus = 'OPEN' | 'CLOSED' | 'PENDING_APPROVAL';

export type OrderStatus = 'OPEN' | 'DRAFT' | 'AWAITING_QR' | 'PENDING_REVIEW' | 'PAID' | 'CANCELLED';

export type PaymentMethod = 'CASH' | 'QR';

export type SkuStatus = 'ACTIVE' | 'DISCONTINUED';