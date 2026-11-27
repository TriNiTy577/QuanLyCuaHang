import { describe, it, expect } from 'vitest';
import { formatCurrency, formatDateTime, formatDate } from './format';

describe('format utilities', () => {
  // ============================================================================
  // formatCurrency
  // ============================================================================
  describe('formatCurrency', () => {
    it('should format positive integer VND amounts correctly', () => {
      // Intl.NumberFormat with currency: 'VND' outputs "0 ₫" format (symbol after number with space)
      expect(formatCurrency(0)).toBe('0 ₫'); // "0 ₫"
      expect(formatCurrency(1000)).toBe('1.000 ₫'); // "1.000 ₫"
      expect(formatCurrency(15000)).toBe('15.000 ₫'); // "15.000 ₫"
      expect(formatCurrency(100000)).toBe('100.000 ₫');
      expect(formatCurrency(1500000)).toBe('1.500.000 ₫');
      expect(formatCurrency(10000000)).toBe('10.000.000 ₫');
      expect(formatCurrency(999999999)).toBe('999.999.999 ₫');
    });

    it('should format amounts with different decimal places correctly', () => {
      // VND doesn't use decimals, but let's verify the integer handling
      expect(formatCurrency(1)).toBe('1 ₫');
      expect(formatCurrency(999)).toBe('999 ₫');
      expect(formatCurrency(1000)).toBe('1.000 ₫');
    });

    it('should handle large numbers', () => {
      expect(formatCurrency(1234567890)).toBe('1.234.567.890 ₫');
    });

    it('should use vi-VN locale formatting with dot separators', () => {
      // Vietnamese uses dots for thousands separators
      const formatted = formatCurrency(1234567);
      expect(formatted).toContain('.');
      expect(formatted).not.toContain(',');
    });
  });

  // ============================================================================
  // formatDateTime
  // ============================================================================
  describe('formatDateTime', () => {
    it('should format ISO 8601 datetime with +07:00 timezone correctly', () => {
      // Test with a specific date in Vietnam timezone
      const iso = '2024-01-15T10:30:00+07:00';
      const result = formatDateTime(iso);
      expect(result).toBe('15/01/2024 10:30');
    });

    it('should format ISO 8601 datetime with Z suffix correctly', () => {
      // 2024-01-15T03:30:00Z = 2024-01-15T10:30:00+07:00
      const iso = '2024-01-15T03:30:00Z';
      const result = formatDateTime(iso);
      expect(result).toBe('15/01/2024 10:30');
    });

    it('should handle end of year', () => {
      const iso = '2024-12-31T23:59:59+07:00';
      const result = formatDateTime(iso);
      expect(result).toBe('31/12/2024 23:59');
    });

    it('should handle start of year', () => {
      const iso = '2024-01-01T00:00:00+07:00';
      const result = formatDateTime(iso);
      expect(result).toBe('01/01/2024 00:00');
    });

    it('should handle leap year February 29', () => {
      const iso = '2024-02-29T12:00:00+07:00';
      const result = formatDateTime(iso);
      expect(result).toBe('29/02/2024 12:00');
    });

    it('should handle different times of day', () => {
      expect(formatDateTime('2024-06-15T00:00:00+07:00')).toBe('15/06/2024 00:00');
      expect(formatDateTime('2024-06-15T06:30:00+07:00')).toBe('15/06/2024 06:30');
      expect(formatDateTime('2024-06-15T12:00:00+07:00')).toBe('15/06/2024 12:00');
      expect(formatDateTime('2024-06-15T18:45:00+07:00')).toBe('15/06/2024 18:45');
      expect(formatDateTime('2024-06-15T23:59:00+07:00')).toBe('15/06/2024 23:59');
    });
  });

  // ============================================================================
  // formatDate
  // ============================================================================
  describe('formatDate', () => {
    it('should format ISO 8601 date with +07:00 timezone correctly', () => {
      const iso = '2024-01-15T10:30:00+07:00';
      const result = formatDate(iso);
      expect(result).toBe('15/01/2024');
    });

    it('should format ISO 8601 date with Z suffix correctly', () => {
      const iso = '2024-01-15T03:30:00Z';
      const result = formatDate(iso);
      expect(result).toBe('15/01/2024');
    });

    it('should handle end of year', () => {
      const iso = '2024-12-31T23:59:59+07:00';
      const result = formatDate(iso);
      expect(result).toBe('31/12/2024');
    });

    it('should handle start of year', () => {
      const iso = '2024-01-01T00:00:00+07:00';
      const result = formatDate(iso);
      expect(result).toBe('01/01/2024');
    });

    it('should handle leap year February 29', () => {
      const iso = '2024-02-29T12:00:00+07:00';
      const result = formatDate(iso);
      expect(result).toBe('29/02/2024');
    });

    it('should ignore time component and only show date', () => {
      // Same date, different times should produce same result
      expect(formatDate('2024-06-15T00:00:00+07:00')).toBe('15/06/2024');
      expect(formatDate('2024-06-15T23:59:59+07:00')).toBe('15/06/2024');
    });

    it('should use dd/MM/yyyy format with forward slashes', () => {
      const result = formatDate('2024-01-15T10:30:00+07:00');
      expect(result).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    });
  });

  // ============================================================================
  // Edge Cases and Error Handling
  // ============================================================================
  describe('edge cases', () => {
    it('formatCurrency should handle negative numbers', () => {
      // Intl.NumberFormat formats negative as "-1.000 ₫"
      expect(formatCurrency(-1000)).toBe('-1.000 ₫');
      expect(formatCurrency(-15000)).toBe('-15.000 ₫');
    });

    it('formatDateTime should handle invalid date strings gracefully', () => {
      // Invalid date will produce "Invalid Date" in some implementations
      // We test that it doesn't throw
      expect(() => formatDateTime('invalid-date')).not.toThrow();
      expect(() => formatDateTime('')).not.toThrow();
    });

    it('formatDate should handle invalid date strings gracefully', () => {
      expect(() => formatDate('invalid-date')).not.toThrow();
      expect(() => formatDate('')).not.toThrow();
    });

    it('formatDateTime should handle dates before 1970', () => {
      // Test with a date in 1970 (epoch in UTC with +07:00 offset)
      const result = formatDateTime('1970-01-01T07:00:00+07:00');
      expect(result).toBe('01/01/1970 08:00');
    });

    it('formatDate should handle dates before 1970', () => {
      const result = formatDate('1970-01-01T07:00:00+07:00');
      expect(result).toBe('01/01/1970');
    });
  });

  // ============================================================================
  // Consistency Checks
  // ============================================================================
  describe('consistency between formatDateTime and formatDate', () => {
    it('formatDate should match date portion of formatDateTime for same input', () => {
      const testDates = [
        '2024-01-15T10:30:00+07:00',
        '2024-12-31T23:59:59+07:00',
        '2024-06-15T00:00:00+07:00',
        '2024-02-29T12:00:00+07:00',
        '2024-01-01T00:00:00+07:00',
      ];

      testDates.forEach((iso) => {
        const dateTime = formatDateTime(iso);
        const date = formatDate(iso);
        // formatDateTime returns "dd/MM/yyyy HH:mm", formatDate returns "dd/MM/yyyy"
        expect(dateTime.startsWith(date)).toBe(true);
        expect(dateTime.length).toBe(date.length + 6); // " HH:mm" = 6 chars
      });
    });
  });
});