import { describe, it, expect } from 'vitest';
import {
  hasRole,
  canAccess,
  canWrite,
  canRead,
  getAccessibleFeatures,
  isOwner,
  isCashier,
  isWarehouse,
  getPrimaryRole,
  getDefaultRoute,
} from './permissions';
import type { Role } from '@/types/enums';

describe('permissions utilities', () => {
  // ============================================================================
  // hasRole
  // ============================================================================
  describe('hasRole', () => {
    it('should return true when user has at least one allowed role', () => {
      expect(hasRole(['OWNER'], ['OWNER'])).toBe(true);
      expect(hasRole(['CASHIER'], ['CASHIER'])).toBe(true);
      expect(hasRole(['WAREHOUSE'], ['WAREHOUSE'])).toBe(true);
    });

    it('should return true when user has one of multiple allowed roles', () => {
      expect(hasRole(['OWNER'], ['OWNER', 'CASHIER'])).toBe(true);
      expect(hasRole(['CASHIER'], ['OWNER', 'CASHIER'])).toBe(true);
      expect(hasRole(['WAREHOUSE'], ['OWNER', 'WAREHOUSE'])).toBe(true);
    });

    it('should return true when user has multiple roles and one matches', () => {
      expect(hasRole(['OWNER', 'CASHIER'], ['WAREHOUSE', 'CASHIER'])).toBe(true);
      expect(hasRole(['CASHIER', 'WAREHOUSE'], ['OWNER', 'WAREHOUSE'])).toBe(true);
    });

    it('should return false when user has no matching roles', () => {
      expect(hasRole(['CASHIER'], ['OWNER'])).toBe(false);
      expect(hasRole(['WAREHOUSE'], ['CASHIER'])).toBe(false);
      expect(hasRole(['CASHIER'], ['WAREHOUSE', 'OWNER'])).toBe(false);
    });

    it('should return false for empty user roles', () => {
      expect(hasRole([], ['OWNER'])).toBe(false);
      expect(hasRole([], ['OWNER', 'CASHIER'])).toBe(false);
    });

    it('should return false for empty allowed roles', () => {
      expect(hasRole(['OWNER'], [])).toBe(false);
    });

    it('should handle case sensitivity correctly (roles are uppercase)', () => {
      expect(hasRole(['owner' as Role], ['OWNER'])).toBe(false);
      expect(hasRole(['OWNER'], ['owner' as Role])).toBe(false);
    });
  });

  // ============================================================================
  // canAccess
  // ============================================================================
  describe('canAccess', () => {
    it('should behave identically to hasRole', () => {
      const userRoles: Role[] = ['OWNER', 'CASHIER'];
      const requiredRoles: Role[] = ['OWNER'];

      expect(canAccess(userRoles, requiredRoles)).toBe(hasRole(userRoles, requiredRoles));
    });

    it('should return true for owner accessing owner-only feature', () => {
      expect(canAccess(['OWNER'], ['OWNER'])).toBe(true);
    });

    it('should return false for cashier accessing owner-only feature', () => {
      expect(canAccess(['CASHIER'], ['OWNER'])).toBe(false);
    });

    it('should return true for warehouse accessing warehouse feature', () => {
      expect(canAccess(['WAREHOUSE'], ['WAREHOUSE'])).toBe(true);
    });
  });

  // ============================================================================
  // canWrite
  // ============================================================================
  describe('canWrite', () => {
    // users
    it('should allow OWNER to write users', () => {
      expect(canWrite(['OWNER'], 'users')).toBe(true);
    });

    it('should deny CASHIER from writing users', () => {
      expect(canWrite(['CASHIER'], 'users')).toBe(false);
    });

    it('should deny WAREHOUSE from writing users', () => {
      expect(canWrite(['WAREHOUSE'], 'users')).toBe(false);
    });

    // categories
    it('should allow OWNER to write categories', () => {
      expect(canWrite(['OWNER'], 'categories')).toBe(true);
    });

    it('should deny CASHIER from writing categories', () => {
      expect(canWrite(['CASHIER'], 'categories')).toBe(false);
    });

    it('should deny WAREHOUSE from writing categories', () => {
      expect(canWrite(['WAREHOUSE'], 'categories')).toBe(false);
    });

    // skus
    it('should allow OWNER to write skus', () => {
      expect(canWrite(['OWNER'], 'skus')).toBe(true);
    });

    it('should deny CASHIER from writing skus', () => {
      expect(canWrite(['CASHIER'], 'skus')).toBe(false);
    });

    it('should deny WAREHOUSE from writing skus', () => {
      expect(canWrite(['WAREHOUSE'], 'skus')).toBe(false);
    });

    // csv_import
    it('should allow OWNER to write csv_import', () => {
      expect(canWrite(['OWNER'], 'csv_import')).toBe(true);
    });

    it('should deny CASHIER from writing csv_import', () => {
      expect(canWrite(['CASHIER'], 'csv_import')).toBe(false);
    });

    it('should deny WAREHOUSE from writing csv_import', () => {
      expect(canWrite(['WAREHOUSE'], 'csv_import')).toBe(false);
    });

    // receipts
    it('should allow OWNER to write receipts', () => {
      expect(canWrite(['OWNER'], 'receipts')).toBe(true);
    });

    it('should allow WAREHOUSE to write receipts', () => {
      expect(canWrite(['WAREHOUSE'], 'receipts')).toBe(true);
    });

    it('should deny CASHIER from writing receipts', () => {
      expect(canWrite(['CASHIER'], 'receipts')).toBe(false);
    });

    // shifts_approve
    it('should allow OWNER to write shifts_approve', () => {
      expect(canWrite(['OWNER'], 'shifts_approve')).toBe(true);
    });

    it('should deny CASHIER from writing shifts_approve', () => {
      expect(canWrite(['CASHIER'], 'shifts_approve')).toBe(false);
    });

    it('should deny WAREHOUSE from writing shifts_approve', () => {
      expect(canWrite(['WAREHOUSE'], 'shifts_approve')).toBe(false);
    });

    // multiple roles
    it('should allow user with multiple roles if any has write access', () => {
      expect(canWrite(['OWNER', 'CASHIER'], 'receipts')).toBe(true);
      expect(canWrite(['OWNER', 'WAREHOUSE'], 'categories')).toBe(true);
    });
  });

  // ============================================================================
  // canRead
  // ============================================================================
  describe('canRead', () => {
    // users - only OWNER
    it('should allow OWNER to read users', () => {
      expect(canRead(['OWNER'], 'users')).toBe(true);
    });

    it('should deny CASHIER from reading users', () => {
      expect(canRead(['CASHIER'], 'users')).toBe(false);
    });

    it('should deny WAREHOUSE from reading users', () => {
      expect(canRead(['WAREHOUSE'], 'users')).toBe(false);
    });

    // categories - OWNER, CASHIER, WAREHOUSE
    it('should allow OWNER to read categories', () => {
      expect(canRead(['OWNER'], 'categories')).toBe(true);
    });

    it('should allow CASHIER to read categories', () => {
      expect(canRead(['CASHIER'], 'categories')).toBe(true);
    });

    it('should allow WAREHOUSE to read categories', () => {
      expect(canRead(['WAREHOUSE'], 'categories')).toBe(true);
    });

    // skus - OWNER, CASHIER, WAREHOUSE
    it('should allow OWNER to read skus', () => {
      expect(canRead(['OWNER'], 'skus')).toBe(true);
    });

    it('should allow CASHIER to read skus', () => {
      expect(canRead(['CASHIER'], 'skus')).toBe(true);
    });

    it('should allow WAREHOUSE to read skus', () => {
      expect(canRead(['WAREHOUSE'], 'skus')).toBe(true);
    });

    // csv_import - only OWNER
    it('should allow OWNER to read csv_import', () => {
      expect(canRead(['OWNER'], 'csv_import')).toBe(true);
    });

    it('should deny CASHIER from reading csv_import', () => {
      expect(canRead(['CASHIER'], 'csv_import')).toBe(false);
    });

    it('should deny WAREHOUSE from reading csv_import', () => {
      expect(canRead(['WAREHOUSE'], 'csv_import')).toBe(false);
    });

    // receipts - OWNER, WAREHOUSE
    it('should allow OWNER to read receipts', () => {
      expect(canRead(['OWNER'], 'receipts')).toBe(true);
    });

    it('should allow WAREHOUSE to read receipts', () => {
      expect(canRead(['WAREHOUSE'], 'receipts')).toBe(true);
    });

    it('should deny CASHIER from reading receipts', () => {
      expect(canRead(['CASHIER'], 'receipts')).toBe(false);
    });

    // shifts_approve - only OWNER
    it('should allow OWNER to read shifts_approve', () => {
      expect(canRead(['OWNER'], 'shifts_approve')).toBe(true);
    });

    it('should deny CASHIER from reading shifts_approve', () => {
      expect(canRead(['CASHIER'], 'shifts_approve')).toBe(false);
    });

    it('should deny WAREHOUSE from reading shifts_approve', () => {
      expect(canRead(['WAREHOUSE'], 'shifts_approve')).toBe(false);
    });

    // multiple roles
    it('should allow if any role has read access', () => {
      expect(canRead(['CASHIER', 'WAREHOUSE'], 'receipts')).toBe(true);
      expect(canRead(['OWNER', 'CASHIER'], 'users')).toBe(true);
    });
  });

  // ============================================================================
  // getAccessibleFeatures
  // ============================================================================
  describe('getAccessibleFeatures', () => {
    it('grants POS to OWNER and CASHIER, keeps WAREHOUSE out of POS and shifts', () => {
      expect(canWrite(['OWNER'], 'pos')).toBe(true);
      expect(canWrite(['CASHIER'], 'pos')).toBe(true);
      expect(canWrite(['WAREHOUSE'], 'pos')).toBe(false);
      expect(canRead(['WAREHOUSE'], 'shifts')).toBe(false);
    });
    it('should return all features for OWNER', () => {
      const features = getAccessibleFeatures(['OWNER']);
      expect(features).toEqual([
        'users',
        'categories',
        'skus',
        'csv_import',
        'receipts',
        'shifts_approve',
        'pos',
      ]);
    });

    it('should include POS for CASHIER', () => {
      const features = getAccessibleFeatures(['CASHIER']);
      expect(features).toEqual(['categories', 'skus', 'pos']);
    });

    it('should return read-only features for WAREHOUSE', () => {
      const features = getAccessibleFeatures(['WAREHOUSE']);
      expect(features).toEqual(['categories', 'skus', 'receipts']);
    });

    it('should return combined features for multiple roles', () => {
      const features = getAccessibleFeatures(['CASHIER', 'WAREHOUSE']);
      expect(features).toEqual(['categories', 'skus', 'receipts', 'pos']);
    });

    it('should return OWNER features when OWNER is among roles', () => {
      const features = getAccessibleFeatures(['OWNER', 'CASHIER']);
      expect(features).toEqual([
        'users',
        'categories',
        'skus',
        'csv_import',
        'receipts',
        'shifts_approve',
        'pos',
      ]);
    });

    it('should return empty array for unknown role', () => {
      const features = getAccessibleFeatures(['UNKNOWN' as Role]);
      expect(features).toEqual([]);
    });

    it('should return empty array for empty roles', () => {
      const features = getAccessibleFeatures([]);
      expect(features).toEqual([]);
    });
  });

  // ============================================================================
  // Role Check Helpers
  // ============================================================================
  describe('isOwner', () => {
    it('should return true for OWNER role', () => {
      expect(isOwner(['OWNER'])).toBe(true);
      expect(isOwner(['OWNER', 'CASHIER'])).toBe(true);
    });

    it('should return false for non-OWNER roles', () => {
      expect(isOwner(['CASHIER'])).toBe(false);
      expect(isOwner(['WAREHOUSE'])).toBe(false);
      expect(isOwner(['CASHIER', 'WAREHOUSE'])).toBe(false);
      expect(isOwner([])).toBe(false);
    });
  });

  describe('isCashier', () => {
    it('should return true for CASHIER role', () => {
      expect(isCashier(['CASHIER'])).toBe(true);
      expect(isCashier(['OWNER', 'CASHIER'])).toBe(true);
    });

    it('should return false for non-CASHIER roles', () => {
      expect(isCashier(['OWNER'])).toBe(false);
      expect(isCashier(['WAREHOUSE'])).toBe(false);
      expect(isCashier([])).toBe(false);
    });
  });

  describe('isWarehouse', () => {
    it('should return true for WAREHOUSE role', () => {
      expect(isWarehouse(['WAREHOUSE'])).toBe(true);
      expect(isWarehouse(['OWNER', 'WAREHOUSE'])).toBe(true);
    });

    it('should return false for non-WAREHOUSE roles', () => {
      expect(isWarehouse(['OWNER'])).toBe(false);
      expect(isWarehouse(['CASHIER'])).toBe(false);
      expect(isWarehouse([])).toBe(false);
    });
  });

  // ============================================================================
  // getPrimaryRole
  // ============================================================================
  describe('getPrimaryRole', () => {
    it('should return OWNER when present (highest priority)', () => {
      expect(getPrimaryRole(['OWNER', 'CASHIER', 'WAREHOUSE'])).toBe('OWNER');
      expect(getPrimaryRole(['CASHIER', 'OWNER'])).toBe('OWNER');
      expect(getPrimaryRole(['WAREHOUSE', 'OWNER'])).toBe('OWNER');
    });

    it('should return CASHIER when OWNER not present', () => {
      expect(getPrimaryRole(['CASHIER', 'WAREHOUSE'])).toBe('CASHIER');
      expect(getPrimaryRole(['WAREHOUSE', 'CASHIER'])).toBe('CASHIER');
    });

    it('should return WAREHOUSE when only WAREHOUSE present', () => {
      expect(getPrimaryRole(['WAREHOUSE'])).toBe('WAREHOUSE');
    });

    it('should return first role when no priority roles present', () => {
      expect(getPrimaryRole(['UNKNOWN' as Role, 'OTHER' as Role])).toBe('UNKNOWN');
    });

    it('should return null for empty roles', () => {
      expect(getPrimaryRole([])).toBeNull();
    });
  });

  // ============================================================================
  // getDefaultRoute
  // ============================================================================
  describe('getDefaultRoute', () => {
    it('should return /dashboard for OWNER', () => {
      expect(getDefaultRoute(['OWNER'])).toBe('/dashboard');
      expect(getDefaultRoute(['OWNER', 'CASHIER'])).toBe('/dashboard');
    });

    it('should return /pos for CASHIER (without OWNER)', () => {
      expect(getDefaultRoute(['CASHIER'])).toBe('/pos');
      expect(getDefaultRoute(['CASHIER', 'WAREHOUSE'])).toBe('/pos');
    });

    it('should return /goods-receipts for WAREHOUSE (without OWNER/CASHIER)', () => {
      expect(getDefaultRoute(['WAREHOUSE'])).toBe('/goods-receipts');
    });

    it('should return /login for unknown/empty roles', () => {
      expect(getDefaultRoute([])).toBe('/login');
      expect(getDefaultRoute(['UNKNOWN' as Role])).toBe('/login');
    });
  });
});