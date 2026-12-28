import type { LocalDate, LocalTime, TimeOff, TimeRange, Weekday, WorkDay } from '@/lib/contract';
import { addDays, localDate, localTime } from '@/lib/format';

export const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];
const STEP = 15;
const BREAK = 60;

export type DayProblem = 'order' | 'overlap';

export function toMinutes(time: LocalTime): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function toTime(minutes: number): LocalTime {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** All seven days, each with its intervals in order. */
export function fullWeek(week: WorkDay[]): WorkDay[] {
  return WEEKDAYS.map((weekday) => ({
    weekday,
    ranges: (week.find((day) => day.weekday === weekday)?.ranges ?? [])
      .map(({ start, end }) => ({ start, end }))
      .sort((a, b) => a.start.localeCompare(b.start)),
  }));
}

export function sameWeek(a: WorkDay[], b: WorkDay[]): boolean {
  return JSON.stringify(fullWeek(a)) === JSON.stringify(fullWeek(b));
}

/** What is wrong with a day's intervals, if anything. */
export function dayProblem(ranges: TimeRange[]): DayProblem | null {
  if (ranges.some(({ start, end }) => end <= start)) return 'order';
  const sorted = [...ranges].sort((a, b) => a.start.localeCompare(b.start));
  return sorted.some(({ start }, index) => index > 0 && start < sorted[index - 1].end) ? 'overlap' : null;
}

/** The day with one more interval: after the last one, or by putting a break into it. Null when there is no room. */
export function withAnotherRange(ranges: TimeRange[], open: LocalTime, close: LocalTime): TimeRange[] | null {
  const last = ranges.at(-1);
  if (!last) return [{ start: open, end: close }];
  const start = toMinutes(last.start);
  const end = toMinutes(last.end);
  if (toMinutes(close) - end >= 2 * BREAK) return [...ranges, { start: toTime(end + BREAK), end: close }];
  if (end - start < 3 * BREAK) return null;
  const pause = Math.floor((start + end - BREAK) / 2 / STEP) * STEP;
  return [...ranges.slice(0, -1), { start: last.start, end: toTime(pause) }, { start: toTime(pause + BREAK), end: last.end }];
}

/** The times to choose from, every quarter of an hour, always with those already chosen. */
export function timeOptions(from: LocalTime, to: LocalTime, chosen: LocalTime[] = []): LocalTime[] {
  const times = new Set(chosen);
  for (let at = toMinutes(from); at <= toMinutes(to); at += STEP) times.add(toTime(at));
  return [...times].sort();
}

// ---------- Time off ----------

export type TimeOffDraft = { from: LocalDate; to: LocalDate; wholeDays: boolean; startTime: LocalTime; endTime: LocalTime };
export type TimeOffPeriod = { startDate: LocalDate; startTime: LocalTime; endDate: LocalDate; endTime: LocalTime };

/** What is asked of the server. Whole days end at midnight, when the next day starts. */
export function periodOf({ from, to, wholeDays, startTime, endTime }: TimeOffDraft): TimeOffPeriod {
  return wholeDays
    ? { startDate: from, startTime: '00:00', endDate: addDays(to, 1), endTime: '00:00' }
    : { startDate: from, startTime, endDate: to, endTime };
}

export type TimeOffProblems = { from?: 'required'; to?: 'required' | 'past' | 'order'; endTime?: 'order' };

export function timeOffProblems(draft: TimeOffDraft, today: LocalDate): TimeOffProblems {
  const problems: TimeOffProblems = {};
  if (!draft.from) problems.from = 'required';
  if (!draft.to) problems.to = 'required';
  else if (draft.from && draft.to < draft.from) problems.to = 'order';
  else if (draft.to < today) problems.to = 'past';
  else if (!draft.wholeDays && draft.from === draft.to && draft.endTime <= draft.startTime) problems.endTime = 'order';
  return problems;
}

/** The first and last day of time off; times is null when it takes whole days. */
export function timeOffSpan(off: Pick<TimeOff, 'startsAt' | 'endsAt'>): {
  first: LocalDate;
  last: LocalDate;
  times: TimeRange | null;
} {
  const start = localTime(off.startsAt);
  const end = localTime(off.endsAt);
  const whole = start === '00:00' && end === '00:00';
  return {
    first: localDate(off.startsAt),
    last: whole ? addDays(localDate(off.endsAt), -1) : localDate(off.endsAt),
    times: whole ? null : { start, end },
  };
}
