import type { LocalDate, LocalTime, Weekday } from '@/lib/contract';

/** The studio's clock. Never the server's or the browser's. */
export const TIMEZONE = 'Europe/Istanbul';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIMEZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

function local(at: Date): { date: LocalDate; time: LocalTime } {
  const part = Object.fromEntries(formatter.formatToParts(at).map(({ type, value }) => [type, value]));
  return { date: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}:${part.minute}` };
}

export const localDate = (at: Date): LocalDate => local(at).date;
export const localTime = (at: Date): LocalTime => local(at).time;

export function isLocalDate(value: string): boolean {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(value);
}

export const isLocalTime = (value: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** The instant at which the studio's clock shows this date and time. */
export function toInstant(date: LocalDate, time: LocalTime): Date {
  const wanted = Date.parse(`${date}T${time}:00Z`);
  let at = wanted;
  // The second pass settles a guess that fell on the other side of a clock change.
  for (let pass = 0; pass < 2; pass += 1) {
    const shown = local(new Date(at));
    at += wanted - Date.parse(`${shown.date}T${shown.time}:00Z`);
  }
  return new Date(at);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

/** Whole days from one date to another; negative when it lies before. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
}

/** 1 = Monday ... 7 = Sunday. */
export function weekdayOf(date: LocalDate): Weekday {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() || 7) as Weekday;
}

/** The instants a local date starts and ends at. */
export function dayBounds(date: LocalDate): { start: Date; end: Date } {
  return { start: toInstant(date, '00:00'), end: toInstant(addDays(date, 1), '00:00') };
}

export function minutesOf(time: LocalTime): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}
