import type { BookingRules, BusinessHours, LocalDate, TimeRange } from '@/lib/contract';
import { addDays, HOUR, localDate, MINUTE, minutesOf, toInstant } from './time';

/** Epoch milliseconds; the end is not part of it. */
export type Span = { start: number; end: number };

export const overlaps = (a: Span, b: Span): boolean => a.start < b.end && b.start < a.end;

/** True when one stretch of work holds the whole visit. */
export const covers = (spans: Span[], visit: Span): boolean =>
  spans.some((span) => span.start <= visit.start && visit.end <= span.end);

/**
 * When a specialist works on a date: their shifts inside the opening hours.
 * Shifts that touch are joined, so a visit may run across the seam.
 */
export function workingSpans(date: LocalDate, hours: BusinessHours | undefined, shifts: TimeRange[]): Span[] {
  if (!hours || hours.closed || !hours.open || !hours.close) return [];
  const open = toInstant(date, hours.open).getTime();
  const close = toInstant(date, hours.close).getTime();
  const spans: Span[] = [];
  for (const shift of [...shifts].sort((a, b) => minutesOf(a.start) - minutesOf(b.start))) {
    const start = Math.max(open, toInstant(date, shift.start).getTime());
    const end = Math.min(close, toInstant(date, shift.end).getTime());
    if (end <= start) continue;
    const last = spans.at(-1);
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else spans.push({ start, end });
  }
  return spans;
}

/** Working minutes left once time off is taken out. */
export function availableMinutes(spans: Span[], timeOff: Span[]): number {
  let total = 0;
  for (const span of spans) {
    let from = span.start;
    for (const off of timeOff.filter((item) => overlaps(item, span)).sort((a, b) => a.start - b.start)) {
      total += Math.max(0, off.start - from);
      from = Math.max(from, off.end);
    }
    total += Math.max(0, span.end - from);
  }
  return Math.round(total / MINUTE);
}

export type SlotQuery = {
  date: LocalDate;
  hours: BusinessHours | undefined;
  shifts: TimeRange[];
  timeOff: Span[];
  durationMinutes: number;
  rules: BookingRules;
  now: Date;
};

/**
 * Every start the rules allow for one specialist, before other visits are
 * looked at. The grid is counted from the opening time.
 */
export function allowedStarts({ date, hours, shifts, timeOff, durationMinutes, rules, now }: SlotQuery): number[] {
  const today = localDate(now);
  if (date < today || date > addDays(today, rules.windowDays) || !hours?.open) return [];
  const open = toInstant(date, hours.open).getTime();
  const step = rules.slotIntervalMinutes * MINUTE;
  const earliest = now.getTime() + rules.minNoticeHours * HOUR;
  const starts: number[] = [];
  for (const span of workingSpans(date, hours, shifts)) {
    let start = open + Math.ceil((span.start - open) / step) * step;
    for (; start + durationMinutes * MINUTE <= span.end; start += step) {
      const visit = { start, end: start + durationMinutes * MINUTE };
      if (start >= earliest && !timeOff.some((off) => overlaps(off, visit))) starts.push(start);
    }
  }
  return starts;
}

/** The allowed starts that no other visit is in the way of. */
export function freeStarts(query: SlotQuery, visits: Span[]): number[] {
  const length = query.durationMinutes * MINUTE;
  return allowedStarts(query).filter((start) => !visits.some((visit) => overlaps(visit, { start, end: start + length })));
}
