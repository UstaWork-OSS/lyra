import { randomBytes } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { chooseSpecialist, slotsOn, type Availability, type Candidate } from '@/lib/server/availability';
import { toInstant } from '@/lib/server/time';
import { manageToken, newBookingCode, normalizeCode, readManageToken } from '@/lib/server/tokens';

beforeAll(() => {
  process.env.APP_SECRET = randomBytes(24).toString('hex');
});

describe('private link', () => {
  it('opens only the booking it was made for', () => {
    const code = newBookingCode();
    const token = manageToken(code);
    expect(readManageToken(token)).toBe(code);
    expect(readManageToken(`${newBookingCode()}.${token.split('.')[1]}`)).toBeNull();
    expect(readManageToken(`${token}.x`)).toBeNull();
    expect(readManageToken(code)).toBeNull();
    expect(readManageToken(null)).toBeNull();
  });

  it('has a code that survives how people type it', () => {
    const code = newBookingCode();
    expect(code).toHaveLength(10);
    expect(normalizeCode(` ${code.slice(0, 5)}-${code.slice(5).toLowerCase()} `)).toBe(code);
    expect(normalizeCode('short')).toBeNull();
  });
});

describe('choosing a specialist', () => {
  const date = '2027-03-01';
  const at = (time: string) => toInstant(date, time);
  const now = toInstant('2027-02-20', '12:00');
  const person = (id: string, ...visits: [string, string][]): Candidate => ({
    id,
    shifts: [{ weekday: 1, start: '09:00', end: '12:00' }],
    timeOff: [],
    visits: visits.map(([start, end]) => ({ start: at(start).getTime(), end: at(end).getTime() })),
  });
  const day = (...candidates: Candidate[]): Availability => ({
    rules: { slotIntervalMinutes: 15, minNoticeHours: 2, windowDays: 60, changeCutoffHours: 24 },
    hours: [{ weekday: 1, closed: false, open: '09:00', close: '20:00' }],
    durationMinutes: 60,
    candidates,
  });

  it('takes the least busy of those who are free', () => {
    const team = day(person('busy', ['09:00', '11:00']), person('calm', ['09:00', '09:30']), person('taken', ['11:00', '11:15']));
    expect(chooseSpecialist(team, at('11:00'), now)).toBe('calm');
  });

  it('tells a taken time from one that is never offered', () => {
    const one = day(person('one', ['09:00', '10:00']));
    expect(() => chooseSpecialist(one, at('09:30'), now)).toThrow('slot_taken');
    expect(() => chooseSpecialist(one, at('10:05'), now)).toThrow('slot_unavailable');
    expect(() => chooseSpecialist(one, at('11:30'), now)).toThrow('slot_unavailable');
    expect(() => chooseSpecialist(day(), at('10:00'), now)).toThrow('slot_unavailable');
  });

  it('offers a time once when several are free', () => {
    const slots = slotsOn(day(person('a'), person('b', ['09:00', '11:00'])), date, now).slots;
    expect(slots.filter((slot) => slot.time === '11:00')).toHaveLength(1);
    expect(slots[0]).toEqual({ time: '09:00', startsAt: '2027-03-01T06:00:00.000Z' });
  });
});
