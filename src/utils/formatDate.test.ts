import { describe, it, expect } from 'vitest';
import { formatDisplayDate } from './formatDate';

describe('formatDisplayDate', () => {
  it('shows stored dates as "10 Sep 2024" without shifting the day', () => {
    expect(formatDisplayDate('2024-09-10T00:00:00+00:00')).toBe('10 Sep 2024');
    expect(formatDisplayDate('2021-11-05')).toBe('5 Nov 2021');
    expect(formatDisplayDate('2026-01-01T23:30:00-05:00')).toBe('1 Jan 2026');
  });
  it('leaves other values unchanged', () => {
    expect(formatDisplayDate('')).toBe('');
    expect(formatDisplayDate(undefined)).toBe('');
    expect(formatDisplayDate('Coming soon')).toBe('Coming soon');
  });
});
