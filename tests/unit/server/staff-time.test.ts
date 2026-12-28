import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { SessionUser } from '@/lib/contract';
import { staffTarget } from '@/lib/server/access';
import type { AppError } from '@/lib/server/errors';
import { Input } from '@/lib/server/input';
import { readTimeOff, readWeek } from '@/lib/server/staff-time';
import { toInstant } from '@/lib/server/time';

function problems(read: () => unknown) {
  try {
    read();
  } catch (error) {
    return (error as AppError).fields;
  }
  return undefined;
}

describe('whose hours a request is about', () => {
  const staff: SessionUser = { id: randomUUID(), name: 'Elif', email: 'elif@example.com', role: 'staff', staffId: randomUUID() };
  const admin: SessionUser = { ...staff, role: 'admin', staffId: null };

  it('is their own for staff, and never a colleague', () => {
    expect(staffTarget(staff, null)).toBe(staff.staffId);
    expect(() => staffTarget(staff, randomUUID())).toThrow('forbidden');
  });

  it('must be named by an admin who is no specialist', () => {
    const someone = randomUUID();
    expect(staffTarget(admin, someone)).toBe(someone);
    expect(problems(() => staffTarget(admin, null))).toEqual({ staffId: 'required' });
  });
});

describe('a week of shifts', () => {
  const read = (week: unknown) => {
    const input = new Input({ week });
    const days = readWeek(input);
    input.check();
    return days;
  };

  it('is put in order, and shifts may touch', () => {
    const ranges = [{ start: '13:00', end: '18:00' }, { start: '09:00', end: '13:00' }];
    expect(read([{ weekday: 1, ranges }, { weekday: 2, ranges: [] }])).toEqual([
      { weekday: 1, ranges: [ranges[1], ranges[0]] },
      { weekday: 2, ranges: [] },
    ]);
  });

  it('refuses overlaps, backward shifts and a day given twice', () => {
    const overlapping = [{ start: '09:00', end: '13:00' }, { start: '12:00', end: '14:00' }];
    expect(problems(() => read([{ weekday: 1, ranges: overlapping }]))).toEqual({ 'week.0.ranges': 'invalid' });
    expect(problems(() => read([{ weekday: 1, ranges: [{ start: '10:00', end: '10:00' }] }]))).toEqual({
      'week.0.ranges.0.end': 'invalid',
    });
    expect(problems(() => read([{ weekday: 1, ranges: [] }, { weekday: 1, ranges: [] }]))).toEqual({
      'week.1.weekday': 'invalid',
    });
  });
});

describe('time off', () => {
  const now = toInstant('2027-03-01', '12:00');
  const day = { startDate: '2027-03-02', startTime: '09:00', endDate: '2027-03-02', endTime: '12:00' };
  const read = (change: object) => readTimeOff(new Input({ ...day, ...change }), now);

  it('is read in Istanbul time', () => {
    expect(read({ reason: ' Course ' })).toEqual({
      startsAt: new Date('2027-03-02T06:00:00Z'),
      endsAt: new Date('2027-03-02T09:00:00Z'),
      reason: 'Course',
    });
  });

  it('ends after it starts, is not over yet and has a sane length', () => {
    expect(problems(() => read({ endTime: '09:00' }))).toEqual({ endTime: 'invalid' });
    expect(problems(() => read({ endDate: '2027-03-01' }))).toEqual({ endDate: 'invalid' });
    expect(problems(() => read({ startDate: '2027-02-01', endDate: '2027-02-02' }))).toEqual({ endDate: 'invalid' });
    expect(problems(() => read({ endDate: '2029-03-02' }))).toEqual({ endDate: 'invalid' });
  });
});
