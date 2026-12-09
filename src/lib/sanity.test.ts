import { describe, it, expect } from 'vitest';
import { formatCurrency, formatDate } from './utils';

describe('Sanity & Foundation Tests', () => {
  it('should format currency correctly with decimal precision', () => {
    expect(formatCurrency(1250.5)).toBe('$1,250.50');
    expect(formatCurrency('4999.99')).toBe('$4,999.99');
    expect(formatCurrency(0)).toBe('$0.00');
  });

  it('should format dates safely', () => {
    expect(formatDate(null)).toBe('-');
    expect(formatDate(undefined)).toBe('-');
    const testDate = new Date('2026-01-15T00:00:00Z');
    expect(formatDate(testDate)).toBe('Jan 15, 2026');
  });
});
