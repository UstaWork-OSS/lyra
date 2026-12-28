import { db } from '@/lib/db';
import type {
  SessionUser,
  StaffAvailabilityResponse,
  TimeOff,
  TimeRange,
  VisitChoice,
  Weekday,
  WorkDay,
} from '@/lib/contract';
import { lockHours, recheckAccess, staffScope } from './access';
import { chosenColleagues, leavesUncovered, lockUpcomingVisits, resolveVisits, spanOf } from './affected-visits';
import { recordAudit } from './audit';
import { AppError } from './errors';
import type { Input } from './input';
import { overlaps } from './slots';
import { daysBetween, toInstant } from './time';
import { transaction, type Db } from './transaction';

const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];
const MAX_RANGES = 6;
const MAX_TIME_OFF_DAYS = 366;

/** Reads a week of shifts. A day left out is a day off; shifts of one day may touch but not overlap. */
export function readWeek(input: Input): WorkDay[] {
  const seen = new Set<Weekday>();
  return input.list('week', WEEKDAYS.length).map((day) => {
    const weekday = day.oneOf('weekday', WEEKDAYS);
    if (seen.has(weekday)) day.fail('weekday', 'invalid');
    seen.add(weekday);
    const ranges = day.list('ranges', MAX_RANGES).map((range) => {
      const [start, end] = [range.time('start'), range.time('end')];
      if (start && end && end <= start) range.fail('end', 'invalid');
      return { start, end };
    });
    ranges.sort((a, b) => a.start.localeCompare(b.start));
    if (ranges.some((range, index) => index > 0 && range.start < ranges[index - 1].end)) day.fail('ranges', 'invalid');
    return { weekday, ranges };
  });
}

/** Reads time off given in the studio's local time. It must not be over already. */
export function readTimeOff(input: Input, now: Date): { startsAt: Date; endsAt: Date; reason: string | null } {
  const [startDate, startTime] = [input.date('startDate'), input.time('startTime')];
  const [endDate, endTime] = [input.date('endDate'), input.time('endTime')];
  const reason = input.optionalText('reason', { max: 200 });
  input.check();
  const [startsAt, endsAt] = [toInstant(startDate, startTime), toInstant(endDate, endTime)];
  if (endDate < startDate || endsAt <= now || daysBetween(startDate, endDate) > MAX_TIME_OFF_DAYS) {
    input.fail('endDate', 'invalid');
  } else if (endsAt <= startsAt) {
    input.fail('endTime', 'invalid');
  }
  input.check();
  return { startsAt, endsAt, reason };
}

type TimeOffRow = { id: string; staff_id: string; starts_at: Date; ends_at: Date; reason: string | null };

const toTimeOff = (row: TimeOffRow): TimeOff => ({
  id: row.id,
  staffId: row.staff_id,
  startsAt: row.starts_at.toISOString(),
  endsAt: row.ends_at.toISOString(),
  reason: row.reason,
});

/** Time off that touches a period; without an end, everything from then on. */
export async function findTimeOff(on: Db, period: { staffId: string | null; from: Date; to?: Date }): Promise<TimeOff[]> {
  const { rows } = await on.query<TimeOffRow>(
    `SELECT id, staff_id, starts_at, ends_at, reason FROM time_off
     WHERE ($1::uuid IS NULL OR staff_id = $1) AND ends_at > $2 AND ($3::timestamptz IS NULL OR starts_at < $3)
     ORDER BY starts_at, id LIMIT 1000`,
    [period.staffId, period.from, period.to ?? null],
  );
  return rows.map(toTimeOff);
}

/** All seven days; a day off has no shifts. */
async function loadWeek(on: Db, staffId: string): Promise<WorkDay[]> {
  const { rows } = await on.query<TimeRange & { weekday: Weekday }>(
    `SELECT weekday, to_char(start_time, 'HH24:MI') AS start, to_char(end_time, 'HH24:MI') AS end
     FROM work_hours WHERE staff_id = $1 ORDER BY weekday, start_time`,
    [staffId],
  );
  return WEEKDAYS.map((weekday) => ({
    weekday,
    ranges: rows.filter((row) => row.weekday === weekday).map(({ start, end }) => ({ start, end })),
  }));
}

export async function getStaffAvailability(staffId: string, on: Db = db()): Promise<StaffAvailabilityResponse> {
  const staff = await on.query<{ name: string }>('SELECT name FROM staff WHERE id = $1', [staffId]);
  if (!staff.rows[0]) throw new AppError('not_found');
  return {
    staffId: staffId.toLowerCase(),
    staffName: staff.rows[0].name,
    week: await loadWeek(on, staffId),
    timeOff: await findTimeOff(on, { staffId, from: new Date() }),
  };
}

/** Replaces the week, together with what was chosen for each visit the new hours no longer cover. */
export async function replaceWorkHours(
  user: SessionUser,
  staffId: string,
  week: WorkDay[],
  choices: VisitChoice[],
): Promise<StaffAvailabilityResponse> {
  return transaction(async (tx) => {
    const staff = await lockHours(tx, user, staffId, chosenColleagues(choices));
    const before = await loadWeek(tx, staff.id);
    const visits = await lockUpcomingVisits(tx, staff.id);
    const affected = visits.filter((visit) => leavesUncovered(before, week, spanOf(visit)));
    await resolveVisits(tx, user, staff.id, affected, choices);
    const shifts = week.flatMap(({ weekday, ranges }) => ranges.map((range) => ({ weekday, ...range })));
    await tx.query('DELETE FROM work_hours WHERE staff_id = $1', [staffId]);
    await tx.query(
      `INSERT INTO work_hours (staff_id, weekday, start_time, end_time)
       SELECT $1::uuid, x.weekday, x.start_time, x.end_time
       FROM unnest($2::smallint[], $3::time[], $4::time[]) AS x (weekday, start_time, end_time)`,
      [staffId, shifts.map((one) => one.weekday), shifts.map((one) => one.start), shifts.map((one) => one.end)],
    );
    await recordAudit(tx, user, 'work_hours_changed', staff.name);
    return getStaffAvailability(staffId, tx);
  });
}

type NewTimeOff = ReturnType<typeof readTimeOff>;

/**
 * Adds time off, together with what was chosen for each visit in it. The lock
 * keeps a booking from slipping in between the check and the insert.
 */
export async function createTimeOff(
  user: SessionUser,
  staffId: string,
  { startsAt, endsAt, reason }: NewTimeOff,
  choices: VisitChoice[],
): Promise<TimeOff> {
  return transaction(async (tx) => {
    const staff = await lockHours(tx, user, staffId, chosenColleagues(choices));
    const away = { start: startsAt.getTime(), end: endsAt.getTime() };
    const affected = (await lockUpcomingVisits(tx, staff.id)).filter((visit) => overlaps(spanOf(visit), away));
    await resolveVisits(tx, user, staff.id, affected, choices);
    const { rows } = await tx.query<TimeOffRow>(
      `INSERT INTO time_off (staff_id, starts_at, ends_at, reason) VALUES ($1, $2, $3, $4)
       RETURNING id, staff_id, starts_at, ends_at, reason`,
      [staffId, startsAt, endsAt, reason],
    );
    return toTimeOff(rows[0]);
  });
}

export async function deleteTimeOff(user: SessionUser, id: string): Promise<void> {
  await transaction(async (tx) => {
    const staffId = staffScope(await recheckAccess(tx, user, 'anyone'), null);
    const { rows } = await tx.query<{ name: string }>(
      `DELETE FROM time_off t USING staff s
       WHERE t.id = $1 AND s.id = t.staff_id AND ($2::uuid IS NULL OR t.staff_id = $2) RETURNING s.name`,
      [id, staffId],
    );
    if (!rows[0]) throw new AppError('not_found');
    await recordAudit(tx, user, 'time_off_deleted', rows[0].name);
  });
}
