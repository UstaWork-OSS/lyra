import type { VisitChoice, WorkDay } from '@/lib/contract';
import { recordAudit, type Actor } from './audit';
import { isFree, loadAvailability } from './availability';
import { AppError } from './errors';
import type { Input } from './input';
import { queueEmail } from './outbox';
import { covers, workingSpans, type Span } from './slots';
import { findStaffBookings } from './staff-bookings';
import { localDate, weekdayOf } from './time';
import type { Db } from './transaction';

const MAX_CHOICES = 500;
/** Room for that many choices. Only someone signed in can send them. */
export const CHOICES_BODY_BYTES = 96 * 1024;

/** Reads what to do with each affected visit; only the actions named here are accepted. */
export function readChoices(input: Input, actions: readonly VisitChoice['action'][]): VisitChoice[] {
  if (!input.has('choices')) return [];
  return input.list('choices', MAX_CHOICES).map((choice) => {
    const bookingId = choice.id('bookingId').toLowerCase();
    const action = choice.oneOf('action', actions);
    return action === 'reassign'
      ? { bookingId, action, staffId: choice.id('staffId').toLowerCase() }
      : { bookingId, action };
  });
}

/** The colleagues who are to be given a visit. */
export const chosenColleagues = (choices: VisitChoice[]): string[] =>
  choices.flatMap((choice) => (choice.action === 'reassign' ? [choice.staffId] : []));

/**
 * True when a new week no longer covers a visit. A day whose hours stay the
 * same is not asked about again, so a visit that was kept once stays kept.
 */
export function leavesUncovered(before: WorkDay[], after: WorkDay[], visit: Span): boolean {
  const date = localDate(new Date(visit.start));
  const weekday = weekdayOf(date);
  const allDay = { weekday, closed: false, open: '00:00', close: '23:59' };
  const [old, next] = [before, after].map((week) =>
    workingSpans(date, allDay, week.find((day) => day.weekday === weekday)?.ranges ?? []),
  );
  return !covers(next, visit) && JSON.stringify(old) !== JSON.stringify(next);
}

type Visit = { id: string; code: string; service_id: string; starts_at: Date; ends_at: Date };

export const spanOf = (visit: Visit): Span => ({ start: visit.starts_at.getTime(), end: visit.ends_at.getTime() });

/** Every visit a locked specialist still has ahead, locked as well: its client may be changing it right now. */
export async function lockUpcomingVisits(tx: Db, staffId: string): Promise<Visit[]> {
  const { rows } = await tx.query<Visit>(
    `SELECT id, code, service_id, starts_at, ends_at FROM bookings
     WHERE staff_id = $1 AND status IN ('confirmed', 'checked_in') AND ends_at > now()
     ORDER BY starts_at, id FOR UPDATE`,
    [staffId],
  );
  return rows;
}

type Colleague = { id: string; name: string };

/** For each visit, who else offers its service and is free at its time. */
async function freeColleagues(tx: Db, staffId: string, visits: Visit[]): Promise<Map<string, Colleague[]>> {
  const { rows: people } = await tx.query<Colleague & { serviceIds: string[] }>(
    `SELECT s.id, s.name, ARRAY(SELECT x.service_id::text FROM staff_services x WHERE x.staff_id = s.id) AS "serviceIds"
     FROM staff s WHERE s.active AND s.id <> $1 ORDER BY s.created_at, s.name`,
    [staffId],
  );
  const dates = visits.map((visit) => localDate(visit.starts_at)).sort();
  const period = { from: dates[0], to: dates[dates.length - 1] };
  const { hours, candidates } = await loadAvailability(tx, people.map(({ id }) => id), 0, period);
  const calendar = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  return new Map(
    visits.map((visit) => {
      const free = people.filter(({ id, serviceIds }) => {
        const candidate = calendar.get(id);
        return serviceIds.includes(visit.service_id) && candidate && isFree(hours, candidate, spanOf(visit));
      });
      return [visit.id, free.map(({ id, name }) => ({ id, name }))];
    }),
  );
}

/**
 * Does what was chosen for each affected visit, in the transaction of the
 * change that affects them. Refuses all of it, naming the visits that still
 * need a choice, when one has none or its colleague is not free any more. The
 * caller holds the locks of lockHours, so what is free here stays free.
 */
export async function resolveVisits(
  tx: Db,
  actor: Actor,
  staffId: string,
  visits: Visit[],
  choices: VisitChoice[],
): Promise<void> {
  if (visits.length === 0) return;
  const free = await freeColleagues(tx, staffId, visits);
  const chosen = new Map(choices.map((choice) => [choice.bookingId, choice]));
  const open = visits.filter(({ id }) => {
    const choice = chosen.get(id);
    return !choice || (choice.action === 'reassign' && !free.get(id)?.some((one) => one.id === choice.staffId));
  });
  if (open.length > 0) {
    const bookings = await findStaffBookings(tx, { ids: open.map(({ id }) => id) });
    throw new AppError('has_bookings', {
      visits: bookings.map((booking) => ({ booking, specialists: free.get(booking.id) ?? [] })),
    });
  }
  const now = new Date();
  for (const { id, code, starts_at: startsAt } of visits) {
    const choice = chosen.get(id);
    if (!choice || choice.action === 'keep') continue;
    const moves = choice.action === 'reassign';
    if (moves) await tx.query('UPDATE bookings SET staff_id = $2, updated_at = now() WHERE id = $1', [id, choice.staffId]);
    else await tx.query(`UPDATE bookings SET status = 'cancelled', updated_at = now() WHERE id = $1`, [id]);
    await recordAudit(tx, actor, moves ? 'booking_reassigned' : 'booking_cancelled', code);
    if (startsAt > now) await queueEmail(tx, id, moves ? 'change' : 'cancellation');
  }
}
