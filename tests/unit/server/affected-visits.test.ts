import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { db } from '@/lib/db';
import type { SessionUser, VisitChoice, WorkDay } from '@/lib/contract';
import { leavesUncovered, readChoices } from '@/lib/server/affected-visits';
import { AppError } from '@/lib/server/errors';
import { Input } from '@/lib/server/input';
import { updateStatus } from '@/lib/server/schedule';
import { createTimeOff, deleteTimeOff, replaceWorkHours } from '@/lib/server/staff-time';
import { toInstant, weekdayOf } from '@/lib/server/time';
import type { FakeDb } from './fake-db';

vi.mock('@/lib/db', async () => {
  const fake = new (await import('./fake-db')).FakeDb();
  return { db: () => fake };
});

const database = db() as unknown as FakeDb;
const elif = { id: randomUUID(), name: 'Elif', active: true };
const user: SessionUser = { id: randomUUID(), name: 'Elif', email: 'elif@example.com', role: 'staff', staffId: elif.id };
const mert = { id: randomUUID(), name: 'Mert' };
const serviceId = randomUUID();

const date = '2090-03-06';
const weekday = weekdayOf(date);
const at = (time: string) => toInstant(date, time);
const visit = { id: randomUUID(), code: 'ABCDEFGH23', service_id: serviceId, starts_at: at('17:00'), ends_at: at('18:00') };
const worked = [{ weekday, start: '09:00', end: '18:00' }];
const shorter: WorkDay[] = [{ weekday, ranges: [{ start: '09:00', end: '17:00' }] }];
const dayOff = { startsAt: at('12:00'), endsAt: at('20:00'), reason: null };

const WRITES = /^\s*(INSERT|UPDATE|DELETE)/;
const AUDIT = /INSERT INTO audit_log/;

/** Elif has one visit; Mert offers its service and works that day, unless told otherwise. */
function studio({ actor = [user] as unknown[], shifts = worked as unknown[], mertVisits = [] as unknown[] } = {}): void {
  database.reset([
    [/SELECT u\.id, COALESCE/, actor],
    [/FROM staff WHERE id = \$1/, [elif]],
    [/FROM work_hours WHERE staff_id = \$1/, shifts],
    [/service_id, starts_at, ends_at FROM bookings/, [visit]],
    [/FROM staff s WHERE s\.active/, [{ ...mert, serviceIds: [serviceId] }]],
    [/FROM studio_settings/, [{}]],
    [/FROM business_hours/, [{ weekday, closed: false, open: '09:00', close: '20:00' }]],
    [/FROM work_hours WHERE staff_id = ANY/, [{ staff_id: mert.id, weekday, start: '09:00', end: '20:00' }]],
    [/SELECT staff_id, starts_at, ends_at FROM bookings/, mertVisits],
    [/FROM bookings b JOIN staff/, [{ id: visit.id, status: 'confirmed', startsAt: visit.starts_at, endsAt: visit.ends_at }]],
    [/INSERT INTO time_off/, [{ id: randomUUID(), staff_id: elif.id, starts_at: dayOff.startsAt, ends_at: dayOff.endsAt, reason: null }]],
  ]);
}

const refusal = (work: Promise<unknown>): Promise<unknown> =>
  work.then(
    () => null,
    (error: unknown) => (error instanceof AppError ? error.body() : error),
  );
const asked = (specialists: unknown[]) => ({
  error: { code: 'has_bookings', visits: [{ booking: expect.objectContaining({ id: visit.id }), specialists }] },
});

describe('a visit and a new week', () => {
  const span = { start: at('17:00').getTime(), end: at('18:00').getTime() };
  const week = (...ranges: [string, string][]): WorkDay[] => [
    { weekday, ranges: ranges.map(([start, end]) => ({ start, end })) },
  ];

  it('is affected once the hours of its day no longer hold all of it', () => {
    const before = week(['09:00', '18:00']);
    expect(leavesUncovered(before, week(['09:00', '17:30']), span)).toBe(true);
    expect(leavesUncovered(before, [], span)).toBe(true);
    expect(leavesUncovered(before, week(['12:00', '18:00']), span)).toBe(false);
    expect(leavesUncovered(before, week(['09:00', '17:30'], ['17:30', '18:00']), span)).toBe(false);
  });

  it('is asked about again only when that day changes again', () => {
    const kept = week(['09:00', '17:00']);
    expect(leavesUncovered(kept, kept, span)).toBe(false);
    expect(leavesUncovered(kept, [], span)).toBe(true);
  });
});

describe('choices', () => {
  it('can keep a visit through new hours but not through time off', () => {
    const input = () => new Input({ choices: [{ bookingId: visit.id, action: 'keep', staffId: mert.id }] });
    expect(readChoices(input(), ['keep', 'reassign', 'cancel'])).toEqual([{ bookingId: visit.id, action: 'keep' }]);
    const timeOff = input();
    readChoices(timeOff, ['reassign', 'cancel']);
    expect(() => timeOff.check()).toThrow('invalid_input');
  });
});

describe('saving hours and time off', () => {
  const save = (choices: VisitChoice[]) => replaceWorkHours(user, elif.id, shorter, choices);
  const reassign: VisitChoice = { bookingId: visit.id, action: 'reassign', staffId: mert.id };
  const cancel: VisitChoice = { bookingId: visit.id, action: 'cancel' };

  it('names the visits and who could take them, and saves nothing', async () => {
    for (const work of [() => save([]), () => createTimeOff(user, elif.id, dayOff, [])]) {
      studio();
      expect(await refusal(work())).toEqual(asked([mert]));
      expect(database.valuesOf(WRITES)).toEqual([]);
    }
  });

  it('gives a visit to a colleague, records it and tells the client', async () => {
    studio();
    await save([reassign]);
    expect(database.valuesOf(/UPDATE bookings SET staff_id/)).toEqual([[visit.id, mert.id]]);
    expect(database.valuesOf(/INSERT INTO email_outbox/)).toEqual([[visit.id, 'change']]);
    expect(database.valuesOf(AUDIT).map((values) => values.slice(2))).toEqual([
      ['booking_reassigned', visit.code],
      ['work_hours_changed', 'Elif'],
    ]);
    expect(database.valuesOf(/INSERT INTO work_hours/)).toHaveLength(1);
  });

  it('asks again when the colleague is not free any more', async () => {
    studio({ mertVisits: [{ staff_id: mert.id, starts_at: at('17:30'), ends_at: at('18:30') }] });
    expect(await refusal(save([reassign]))).toEqual(asked([]));
    expect(database.valuesOf(WRITES)).toEqual([]);
  });

  it('cancels a visit for time off, records it and tells the client', async () => {
    studio();
    await createTimeOff(user, elif.id, dayOff, [cancel]);
    expect(database.valuesOf(/SET status = 'cancelled'/)).toEqual([[visit.id]]);
    expect(database.valuesOf(/INSERT INTO email_outbox/)).toEqual([[visit.id, 'cancellation']]);
    expect(database.valuesOf(AUDIT)).toEqual([[user.id, 'Elif', 'booking_cancelled', visit.code]]);
  });

  it('leaves a kept visit alone', async () => {
    studio();
    await save([{ bookingId: visit.id, action: 'keep' }]);
    expect(database.valuesOf(/UPDATE bookings/)).toEqual([]);
    expect(database.valuesOf(/INSERT INTO work_hours/)).toHaveLength(1);
  });

  it('is refused once the person has left or belongs to another specialist', async () => {
    for (const actor of [[], [{ ...user, staffId: mert.id }]]) {
      for (const work of [() => save([cancel]), () => createTimeOff(user, elif.id, dayOff, [cancel])]) {
        studio({ actor });
        await expect(work()).rejects.toThrow('forbidden');
        expect(database.valuesOf(WRITES)).toEqual([]);
      }
    }
  });

  it('and visits are refused to someone who was deactivated meanwhile', async () => {
    studio({ actor: [] });
    await expect(updateStatus(user, visit.id, 'cancelled')).rejects.toThrow('forbidden');
    await expect(deleteTimeOff(user, randomUUID())).rejects.toThrow('forbidden');
    expect(database.valuesOf(WRITES)).toEqual([]);
  });
});
