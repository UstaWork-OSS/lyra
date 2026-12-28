import { db } from '@/lib/db';
import type { AvailableDaysResponse, BookingRules, BusinessHours, LocalDate, SlotsResponse, TimeRange } from '@/lib/contract';
import { AppError } from './errors';
import { allowedStarts, covers, freeStarts, overlaps, workingSpans, type SlotQuery, type Span } from './slots';
import { loadSettings } from './studio';
import { addDays, dayBounds, daysBetween, localDate, localTime, MINUTE, weekdayOf } from './time';
import type { Db } from './transaction';

export type Candidate = { id: string; shifts: (TimeRange & { weekday: number })[]; timeOff: Span[]; visits: Span[] };
export type Availability = {
  rules: BookingRules;
  hours: BusinessHours[];
  durationMinutes: number;
  candidates: Candidate[];
};

/**
 * Active specialists who offer a service: the chosen one, or all for 'any'.
 * With lock, nobody else can book, move or block their time until the
 * transaction ends. Locks are taken in id order, so two never wait on each other.
 */
export async function bookableStaff(on: Db, serviceId: string, staffId: string, lock = false): Promise<string[]> {
  const { rows } = await on.query<{ id: string }>(
    `SELECT s.id FROM staff s JOIN staff_services x ON x.staff_id = s.id
     WHERE x.service_id = $1 AND s.active AND ($2::uuid IS NULL OR s.id = $2)
     ORDER BY s.id ${lock ? 'FOR NO KEY UPDATE OF s' : ''}`,
    [serviceId, staffId === 'any' ? null : staffId],
  );
  return rows.map((row) => row.id);
}

type Period = { from: LocalDate; to: LocalDate; ignoreBookingId?: string };

export async function loadAvailability(
  on: Db,
  staffIds: string[],
  durationMinutes: number,
  { from, to, ignoreBookingId }: Period,
): Promise<Availability> {
  const period = [staffIds, dayBounds(from).start, dayBounds(to).end];
  type SpanRow = { staff_id: string; starts_at: Date; ends_at: Date };
  const { rules, hours } = await loadSettings(on);
  const shifts = await on.query<TimeRange & { staff_id: string; weekday: number }>(
    `SELECT staff_id, weekday, to_char(start_time, 'HH24:MI') AS start, to_char(end_time, 'HH24:MI') AS end
     FROM work_hours WHERE staff_id = ANY($1::uuid[])`,
    [staffIds],
  );
  const timeOff = await on.query<SpanRow>(
    `SELECT staff_id, starts_at, ends_at FROM time_off
     WHERE staff_id = ANY($1::uuid[]) AND ends_at > $2 AND starts_at < $3`,
    period,
  );
  const visits = await on.query<SpanRow>(
    `SELECT staff_id, starts_at, ends_at FROM bookings
     WHERE staff_id = ANY($1::uuid[]) AND ends_at > $2 AND starts_at < $3
       AND status <> 'cancelled' AND id IS DISTINCT FROM $4::uuid`,
    [...period, ignoreBookingId ?? null],
  );
  const spansOf = (rows: SpanRow[], id: string): Span[] =>
    rows.filter((row) => row.staff_id === id).map((row) => ({ start: row.starts_at.getTime(), end: row.ends_at.getTime() }));
  return {
    rules,
    hours,
    durationMinutes,
    candidates: staffIds.map((id) => ({
      id,
      shifts: shifts.rows.filter((row) => row.staff_id === id),
      timeOff: spansOf(timeOff.rows, id),
      visits: spansOf(visits.rows, id),
    })),
  };
}

function slotQuery(availability: Availability, candidate: Candidate, date: LocalDate, now: Date): SlotQuery {
  const weekday = weekdayOf(date);
  return {
    date,
    hours: availability.hours.find((day) => day.weekday === weekday),
    shifts: candidate.shifts.filter((shift) => shift.weekday === weekday),
    timeOff: candidate.timeOff,
    durationMinutes: availability.durationMinutes,
    rules: availability.rules,
    now,
  };
}

export function slotsOn(availability: Availability, date: LocalDate, now: Date): SlotsResponse {
  const starts = availability.candidates.flatMap((one) => freeStarts(slotQuery(availability, one, date, now), one.visits));
  const distinct = [...new Set(starts)].sort((a, b) => a - b).map((start) => new Date(start));
  return { date, slots: distinct.map((at) => ({ startsAt: at.toISOString(), time: localTime(at) })) };
}

const bookedTime = (candidate: Candidate): number =>
  candidate.visits.reduce((total, visit) => total + visit.end - visit.start, 0);

/**
 * Who takes a visit at this time: the least busy that day among those free.
 * Expects the availability of that one day.
 */
export function chooseSpecialist(availability: Availability, startsAt: Date, now: Date): string {
  const start = startsAt.getTime();
  const visit = { start, end: start + availability.durationMinutes * MINUTE };
  const date = localDate(startsAt);
  const allowed = availability.candidates.filter((one) =>
    allowedStarts(slotQuery(availability, one, date, now)).includes(start),
  );
  if (allowed.length === 0) throw new AppError('slot_unavailable');
  const free = allowed.filter((one) => !one.visits.some((other) => overlaps(other, visit)));
  if (free.length === 0) throw new AppError('slot_taken');
  return free.reduce((best, one) => (bookedTime(one) < bookedTime(best) ? one : best)).id;
}

/**
 * True when a specialist works at that time and has nothing else in it. The
 * notice, the window and the grid do not count: the visit is booked already.
 */
export function isFree(hours: BusinessHours[], candidate: Candidate, visit: Span): boolean {
  const date = localDate(new Date(visit.start));
  const weekday = weekdayOf(date);
  const shifts = candidate.shifts.filter((shift) => shift.weekday === weekday);
  const spans = workingSpans(date, hours.find((day) => day.weekday === weekday), shifts);
  return covers(spans, visit) && ![...candidate.timeOff, ...candidate.visits].some((other) => overlaps(other, visit));
}

async function serviceDuration(serviceId: string): Promise<number> {
  const { rows } = await db().query<{ duration_minutes: number }>(
    'SELECT duration_minutes FROM services WHERE id = $1 AND active',
    [serviceId],
  );
  if (!rows[0]) throw new AppError('not_found');
  return rows[0].duration_minutes;
}

export async function availableSlots(serviceId: string, staffId: string, date: LocalDate): Promise<SlotsResponse> {
  const duration = await serviceDuration(serviceId);
  const staffIds = await bookableStaff(db(), serviceId, staffId);
  return slotsOn(await loadAvailability(db(), staffIds, duration, { from: date, to: date }), date, new Date());
}

export async function availableDays(
  serviceId: string,
  staffId: string,
  from: LocalDate,
  to: LocalDate,
): Promise<AvailableDaysResponse> {
  const duration = await serviceDuration(serviceId);
  const staffIds = await bookableStaff(db(), serviceId, staffId);
  const availability = await loadAvailability(db(), staffIds, duration, { from, to });
  const now = new Date();
  const dates = Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => addDays(from, index));
  return { days: dates.filter((date) => slotsOn(availability, date, now).slots.length > 0) };
}
