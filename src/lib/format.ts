import type { BusinessHours, Instant, Lang, LocalDate, LocalTime, Weekday } from '@/lib/contract';

/**
 * Money and dates as people read them. An instant is always shown in the
 * studio's zone, never the browser's; a LocalDate has no zone and stays as is.
 */
export const STUDIO_ZONE = 'Europe/Istanbul';

const LOCALES: Record<Lang, string> = { en: 'en-GB', tr: 'tr-TR' };

/** 185000 is ₺1,850 in English and ₺1.850 in Turkish; kuruş show only when there are any. */
export function formatMoney(kurus: number, lang: Lang): string {
  const digits = kurus % 100 === 0 ? 0 : 2;
  const amount = new Intl.NumberFormat(LOCALES[lang], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Math.abs(kurus) / 100);
  return `${kurus < 0 ? '-' : ''}₺${amount}`;
}

const LONG_DATE: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };

export function formatLocalDate(date: LocalDate, lang: Lang, options: Intl.DateTimeFormatOptions = LONG_DATE): string {
  return new Intl.DateTimeFormat(LOCALES[lang], { ...options, timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
}

export function formatDate(instant: Instant, lang: Lang, options: Intl.DateTimeFormatOptions = LONG_DATE): string {
  return new Intl.DateTimeFormat(LOCALES[lang], { ...options, timeZone: STUDIO_ZONE }).format(new Date(instant));
}

/** The studio's clock time of an instant, 'HH:MM'. */
export function localTime(instant: Instant): LocalTime {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: STUDIO_ZONE,
  }).format(new Date(instant));
}

/** The studio's calendar day of an instant, 'YYYY-MM-DD'. */
export function localDate(instant: Instant | Date): LocalDate {
  const parts = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: STUDIO_ZONE,
  }).formatToParts(new Date(instant));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function studioToday(now: Date = new Date()): LocalDate {
  return localDate(now);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const at = new Date(`${date}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

/** 1 is Monday, 7 is Sunday. */
export function weekdayOf(date: LocalDate): Weekday {
  return (new Date(`${date}T12:00:00Z`).getUTCDay() || 7) as Weekday;
}

export function weekdayName(weekday: Weekday, lang: Lang, width: 'short' | 'long' = 'long'): string {
  // 1 January 2024 was a Monday.
  return formatLocalDate(addDays('2024-01-01', weekday - 1), lang, { weekday: width });
}

/** Days in a row with the same hours on one line: 'Mon–Sat 09:00–20:00', 'Sunday closed'. */
export function hoursLines(hours: BusinessHours[], lang: Lang, closedWord: string): { text: string; closed: boolean }[] {
  const groups: { from: Weekday; to: Weekday; closed: boolean; range: string }[] = [];
  for (const day of [...hours].sort((a, b) => a.weekday - b.weekday)) {
    const closed = day.closed || !day.open || !day.close;
    const range = closed ? closedWord : `${day.open}–${day.close}`;
    const last = groups.at(-1);
    if (last && last.range === range && last.to === day.weekday - 1) last.to = day.weekday;
    else groups.push({ from: day.weekday, to: day.weekday, closed, range });
  }
  return groups.map(({ from, to, closed, range }) => ({
    closed,
    text: `${from === to ? weekdayName(from, lang) : `${weekdayName(from, lang, 'short')}–${weekdayName(to, lang, 'short')}`} ${range}`,
  }));
}
