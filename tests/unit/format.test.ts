import { describe, expect, it } from 'vitest';
import type { BusinessHours, Weekday } from '@/lib/contract';
import { addDays, formatDate, formatLocalDate, formatMoney, hoursLines, localDate, localTime, weekdayName, weekdayOf } from '@/lib/format';

describe('formatMoney', () => {
  it('writes kuruş as lira with the separators of the language', () => {
    expect(formatMoney(185000, 'en')).toBe('₺1,850');
    expect(formatMoney(185000, 'tr')).toBe('₺1.850');
    expect(formatMoney(0, 'en')).toBe('₺0');
  });

  it('shows kuruş only when there are any', () => {
    expect(formatMoney(95050, 'en')).toBe('₺950.50');
    expect(formatMoney(95050, 'tr')).toBe('₺950,50');
  });
});

describe('dates', () => {
  // 21:30 UTC is already the next day in Istanbul.
  const late = '2026-12-28T21:30:00Z';

  it('show an instant in the zone of the studio', () => {
    expect(localTime(late)).toBe('00:30');
    expect(localDate(late)).toBe('2026-12-29');
    expect(formatDate(late, 'en')).toContain('29 December 2026');
    expect(formatDate(late, 'tr')).toContain('29 Aralık 2026');
  });

  it('keep a local date on its own day', () => {
    expect(formatLocalDate('2026-12-28', 'en')).toContain('Monday');
    expect(formatLocalDate('2026-12-28', 'tr')).toContain('Pazartesi');
  });

  it('count days across a month and a year', () => {
    expect(addDays('2026-12-28', 6)).toBe('2027-01-03');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('number the week from Monday to Sunday', () => {
    expect(weekdayOf('2026-12-28')).toBe(1);
    expect(weekdayOf('2027-01-03')).toBe(7);
    expect(weekdayName(7, 'en')).toBe('Sunday');
    expect(weekdayName(7, 'tr')).toBe('Pazar');
  });
});

describe('hoursLines', () => {
  const day = (weekday: number, open: string | null, close: string | null): BusinessHours => ({
    weekday: weekday as Weekday,
    closed: open === null,
    open,
    close,
  });

  it('joins days in a row that have the same hours', () => {
    const week = [1, 2, 3, 4, 5, 6].map((n) => day(n, '09:00', '20:00'));
    expect(hoursLines([day(7, null, null), ...week], 'en', 'closed')).toEqual([
      { text: 'Mon–Sat 09:00–20:00', closed: false },
      { text: 'Sunday closed', closed: true },
    ]);
  });

  it('does not join days that are apart', () => {
    const lines = hoursLines([day(1, '09:00', '20:00'), day(2, '10:00', '18:00'), day(3, '09:00', '20:00')], 'en', 'closed');
    expect(lines).toHaveLength(3);
  });
});
