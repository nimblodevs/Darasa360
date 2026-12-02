import { describe, expect, it } from 'vitest';
import { ageInYears, formatAge, formatDate, formatDateTime } from './format';

describe('date formatting helpers', () => {
  it('formats date-only strings as DD-MMM-YYYY in UTC', () => {
    expect(formatDate('2026-05-10')).toBe('10-May-2026');
    expect(formatDate('2026-01-01T00:00:00.000Z')).toBe('01-Jan-2026');
    expect(formatDate('')).toBe('—');
    expect(formatDate('2026-02-30')).toBe('—');
  });

  it('formats date-time strings with DD-MMM-YYYY HH:mm', () => {
    const formatted = formatDateTime('2026-05-10T09:30:00Z');
    expect(formatted).toMatch(/^10-May-2026 \d{2}:\d{2}$/);
    expect(formatDateTime(null)).toBe('—');
  });

  it('computes age in years and formats age labels', () => {
    const year = new Date().getUTCFullYear() - 10;
    expect(ageInYears(`${year}-01-01`)).toBe(10);
    expect(formatAge(`${year}-01-01`)).toBe('10 years');
    expect(formatAge('invalid')).toBe('—');
  });
});
