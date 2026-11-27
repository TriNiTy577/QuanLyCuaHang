/**
 * API Endpoints - Centralized endpoint definitions
 * All endpoints are relative to /api/v1 (configured in client.ts)
 */

export const ENDPOINTS = {
  // Auth
  AUTH: {
    LOGIN: '/auth/login',
    LOGOUT: '/auth/logout',
    ME: '/auth/me',
  },

  // Users (OWNER only)
  USERS: {
    LIST: '/users',
    CREATE: '/users',
    GET: (id: number | string) => `/users/${id}`,
    UPDATE: (id: number | string) => `/users/${id}`,
    UPDATE_ROLES: (id: number | string) => `/users/${id}/roles`,
    RESET_PASSWORD: (id: number | string) => `/users/${id}/reset-password`,
  },

  // Categories
  CATEGORIES: {
    LIST: '/categories',
    CREATE: '/categories',
    GET: (id: number | string) => `/categories/${id}`,
    UPDATE: (id: number | string) => `/categories/${id}`,
  },

  // SKUs
  SKUS: {
    LIST: '/skus',
    GET: (id: number | string) => `/skus/${id}`,
    GET_BY_CODE: (code: string) => `/skus/by-code/${code}`,
    CREATE: '/skus',
    UPDATE: (id: number | string) => `/skus/${id}`,
    IMPORT_PREVIEW: '/skus/import/preview',
    IMPORT_CONFIRM: '/skus/import/confirm',
  },

  // Goods Receipts
  GOODS_RECEIPTS: {
    LIST: '/goods-receipts',
    GET: (id: number | string) => `/goods-receipts/${id}`,
    CREATE: '/goods-receipts',
    UPDATE: (id: number | string) => `/goods-receipts/${id}`,
    CONFIRM: (id: number | string) => `/goods-receipts/${id}/confirm`,
  },

  // Inventory
  INVENTORY: {
    LIST: '/inventory',
  },

  // Shifts
  SHIFTS: {
    OPEN: '/shifts/open',
    CURRENT: '/shifts/current',
    LIST: '/shifts',
    CLOSE: (id: number | string) => `/shifts/${id}/close`,
    APPROVE: (id: number | string) => `/shifts/${id}/approve`,
  },

  // Orders (POS)
  ORDERS: {
    CREATE: '/orders',
    GET: (id: number | string) => `/orders/${id}`,
    ADD_ITEM: (id: number | string) => `/orders/${id}/items`,
    UPDATE_ITEM: (orderId: number | string, itemId: number | string) => `/orders/${orderId}/items/${itemId}`,
    DELETE_ITEM: (orderId: number | string, itemId: number | string) => `/orders/${orderId}/items/${itemId}`,
    CANCEL: (id: number | string) => `/orders/${id}/cancel`,
    PAY_CASH: (id: number | string) => `/orders/${id}/payments/cash`,
  },
} as const;

// Type helpers for endpoint params
export type EndpointParams = {
  [K in keyof typeof ENDPOINTS]: K extends keyof typeof ENDPOINTS
    ? typeof ENDPOINTS[K] extends Record<string, (...args: infer Args) => string>
      ? Args
      : never
    : never;
};