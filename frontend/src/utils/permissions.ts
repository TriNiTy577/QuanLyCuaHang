/**
 * Permission Utilities - RBAC helper functions
 * Centralized permission checks based on user roles
 */

import type { Role } from '@/types/enums';

/**
 * Check if user has any of the allowed roles
 */
export const hasRole = (userRoles: Role[], allowedRoles: Role[]): boolean => {
  return allowedRoles.some((role) => userRoles.includes(role));
};

/**
 * Check if user can access a feature (alias for hasRole)
 */
export const canAccess = (userRoles: Role[], requiredRoles: Role[]): boolean => {
  return hasRole(userRoles, requiredRoles);
};

/**
 * Check if user has write permission for a specific feature
 */
export const canWrite = (
  userRoles: Role[],
  feature: 'users' | 'categories' | 'skus' | 'receipts' | 'shifts_approve' | 'csv_import' | 'pos'
): boolean => {
  switch (feature) {
    case 'users':
    case 'categories':
    case 'skus':
    case 'csv_import':
      return userRoles.includes('OWNER');

    case 'receipts':
      return userRoles.includes('OWNER') || userRoles.includes('WAREHOUSE');

    case 'shifts_approve':
      return userRoles.includes('OWNER');

    case 'pos':
      return hasRole(userRoles, ['CASHIER', 'OWNER']);

    default:
      return false;
  }
};

/**
 * Check if user has read permission for a specific feature
 */
export const canRead = (
  userRoles: Role[],
  feature: 'users' | 'categories' | 'skus' | 'receipts' | 'inventory' | 'shifts' | 'pos' | 'csv_import' | 'shifts_approve'
): boolean => {
  switch (feature) {
    case 'users':
    case 'csv_import':
    case 'shifts_approve':
      return userRoles.includes('OWNER');

    case 'categories':
    case 'skus':
      return userRoles.includes('OWNER') || userRoles.includes('CASHIER') || userRoles.includes('WAREHOUSE');

    case 'receipts':
      return userRoles.includes('OWNER') || userRoles.includes('WAREHOUSE');

    case 'shifts':
      return hasRole(userRoles, ['CASHIER', 'OWNER']);

    case 'inventory':
      return userRoles.includes('OWNER') || userRoles.includes('CASHIER') || userRoles.includes('WAREHOUSE');

    case 'pos':
      return hasRole(userRoles, ['CASHIER', 'OWNER']);

    default:
      return false;
  }
};

/**
 * Get all features user can access (for navigation filtering)
 */
export const getAccessibleFeatures = (userRoles: Role[]): string[] => {
  const features: string[] = [];

  if (canRead(userRoles, 'users')) features.push('users');
  if (canRead(userRoles, 'categories')) features.push('categories');
  if (canRead(userRoles, 'skus')) features.push('skus');
  if (canRead(userRoles, 'csv_import')) features.push('csv_import');
  if (canRead(userRoles, 'receipts')) features.push('receipts');
  if (canRead(userRoles, 'shifts_approve')) features.push('shifts_approve');

  if (canRead(userRoles, 'pos')) features.push('pos');
  return features;
};

/**
 * Check if user is OWNER
 */
export const isOwner = (userRoles: Role[]): boolean => {
  return userRoles.includes('OWNER');
};

/**
 * Check if user is CASHIER
 */
export const isCashier = (userRoles: Role[]): boolean => {
  return userRoles.includes('CASHIER');
};

/**
 * Check if user is WAREHOUSE
 */
export const isWarehouse = (userRoles: Role[]): boolean => {
  return userRoles.includes('WAREHOUSE');
};

/**
 * Get the highest priority role (for display/redirect purposes)
 * Priority: OWNER > CASHIER > WAREHOUSE
 */
export const getPrimaryRole = (userRoles: Role[]): Role | 'UNKNOWN' | null => {
  if (userRoles.includes('OWNER')) return 'OWNER';
  if (userRoles.includes('CASHIER')) return 'CASHIER';
  if (userRoles.includes('WAREHOUSE')) return 'WAREHOUSE';
  if (userRoles.length > 0) return 'UNKNOWN';
  return null;
};

/**
 * Get default route for a role
 */
export const getDefaultRoute = (userRoles: Role[]): string => {
  const primaryRole = getPrimaryRole(userRoles);
  switch (primaryRole) {
    case 'OWNER':
      return '/dashboard';
    case 'CASHIER':
      return '/pos';
    case 'WAREHOUSE':
      return '/goods-receipts';
    default:
      return '/login';
  }
};