import { describe, expect, it } from 'vitest';
import {
  formatAmount,
  formatDate,
  formatNav,
  formatNumber,
  formatPercent,
} from '../src/utils/finance';

describe('finance formatters (T2-3-03)', () => {
  it('formats large amounts with grouping and no scientific notation', () => {
    expect(formatAmount(1234567890.12)).toBe('1,234,567,890.12');
    expect(formatAmount(1e21, { precision: 0 })).toBe('1,000,000,000,000,000,000,000');
    expect(formatAmount(1e21, { precision: 0 })).not.toMatch(/e\+/i);
  });

  it('avoids floating point display artifacts', () => {
    expect(formatAmount(0.1 + 0.2)).toBe('0.30');
    expect(formatAmount(-0)).toBe('0.00');
    expect(formatAmount(1.005, { precision: 2 })).toBe('1.01');
    expect(formatPercent(0.1 + 0.2)).toBe('30.00%');
  });

  it('converts units deterministically', () => {
    expect(formatAmount(123456789, { unit: 'wan' })).toBe('12,345.68万');
    expect(formatAmount(123456789, { unit: 'yi' })).toBe('1.23亿');
    expect(formatAmount(123456789, { unit: 'auto' })).toBe('1.23亿');
    expect(formatAmount(12345, { unit: 'auto' })).toBe('1.23万');
    expect(formatAmount(1234, { unit: 'auto' })).toBe('1,234.00');
    expect(formatAmount(123456789, { unit: 'wan', showUnit: false })).toBe('12,345.68');
    expect(formatAmount(1234.5, { prefix: '¥' })).toBe('¥1,234.50');
    expect(formatAmount(1234.5, { trim: true })).toBe('1,234.5');
  });

  it('formats NAV with 4 decimals by default', () => {
    expect(formatNav(1.234567)).toBe('1.2346');
    expect(formatNav('12345.67891')).toBe('12,345.6789');
    expect(formatNav(1.2, 2)).toBe('1.20');
    expect(formatNav(0, { precision: 4, showSign: true })).toBe('0.0000');
    expect(formatNav(1.2, { showSign: true })).toBe('+1.2000');
    expect(formatNav(-0.00001)).toBe('0.0000');
  });

  it('converts decimal ratios to percentages', () => {
    expect(formatPercent(0.12345)).toBe('12.35%');
    expect(formatPercent(0.0001)).toBe('0.01%');
    expect(formatPercent(-0.05)).toBe('-5.00%');
    expect(formatPercent(0)).toBe('0.00%');
    expect(formatPercent(12.34, { fromRatio: false })).toBe('12.34%');
    expect(formatPercent(0.1234, { precision: 0 })).toBe('12%');
    expect(formatPercent(0.5, { showSuffix: false })).toBe('50.00');
  });

  it('renders empty values as "-"', () => {
    expect(formatAmount(null)).toBe('-');
    expect(formatAmount(undefined)).toBe('-');
    expect(formatAmount('')).toBe('-');
    expect(formatAmount('   ')).toBe('-');
    expect(formatAmount(Number.NaN)).toBe('-');
    expect(formatAmount(Number.POSITIVE_INFINITY)).toBe('-');
    expect(formatAmount('not-a-number')).toBe('-');
    expect(formatNav(null)).toBe('-');
    expect(formatNav(undefined)).toBe('-');
    expect(formatPercent(null)).toBe('-');
    expect(formatPercent(undefined)).toBe('-');
    expect(formatPercent(Number.NaN)).toBe('-');
    expect(formatNumber(null)).toBe('-');
    expect(formatDate(null)).toBe('-');
  });

  it('formatNumber supports grouping and precision', () => {
    expect(formatNumber(1234567)).toBe('1,234,567');
    expect(formatNumber(1234.5678, { precision: 2 })).toBe('1,234.57');
    expect(formatNumber(1234.5, { precision: 2, trim: true, grouping: false })).toBe('1234.5');
  });

  it('formats dates with tokens', () => {
    const date = new Date(2026, 0, 2, 3, 4, 5, 6);
    expect(formatDate(date, 'YYYY-MM-DD HH:mm:ss')).toBe('2026-01-02 03:04:05');
    expect(formatDate(date, 'YYYY/MM/DD')).toBe('2026/01/02');
    expect(formatDate(date, 'HH:mm:ss.SSS')).toBe('03:04:05.006');
    expect(formatDate('invalid-date')).toBe('-');
  });
});
