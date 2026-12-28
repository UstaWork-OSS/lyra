import type { BookingStatus, LocalDate, LocalTime, ScheduleResponse, StaffBooking, TimeOff } from '@/lib/contract';
import { addDays, localDate, localTime, weekdayOf } from '@/lib/format';

export type View = 'day' | 'week';

/** The first and last day a view shows. A week starts on Monday. */
export function periodOf(view: View, date: LocalDate): { from: LocalDate; to: LocalDate } {
  if (view === 'day') return { from: date, to: date };
  const from = addDays(date, 1 - weekdayOf(date));
  return { from, to: addDays(from, 6) };
}

/** The last day that time off touches: an end at midnight belongs to the day before. */
function lastDayOf(off: TimeOff): LocalDate {
  return localDate(new Date(Date.parse(off.endsAt) - 1));
}

/** What happens on one day, the visits in the order they start. */
export function dayEntries(
  { bookings, timeOff }: Pick<ScheduleResponse, 'bookings' | 'timeOff'>,
  day: LocalDate,
): { visits: StaffBooking[]; timeOff: TimeOff[] } {
  return {
    visits: bookings
      .filter((visit) => localDate(visit.startsAt) === day)
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
    timeOff: timeOff.filter((off) => localDate(off.startsAt) <= day && day <= lastDayOf(off)),
  };
}

/** The part of one day that time off takes; null is the whole day. */
export function timeOffOn(off: TimeOff, day: LocalDate): { start: LocalTime; end: LocalTime } | null {
  const start = localDate(off.startsAt) < day ? '00:00' : localTime(off.startsAt);
  const end = localDate(off.endsAt) > day ? '24:00' : localTime(off.endsAt);
  return start === '00:00' && end >= '23:59' ? null : { start, end };
}

const ACTION_ORDER: BookingStatus[] = ['checked_in', 'completed', 'confirmed', 'no_show', 'cancelled'];

/** The status changes to offer: only the allowed ones, the usual next step first. */
export function statusActions({ allowedStatuses }: Pick<StaffBooking, 'allowedStatuses'>): BookingStatus[] {
  return ACTION_ORDER.filter((status) => allowedStatuses.includes(status));
}
