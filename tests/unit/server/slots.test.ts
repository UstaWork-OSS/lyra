import { describe, expect, it } from 'vitest';
import type { BusinessHours } from '@/lib/contract';
import { allowedStarts, availableMinutes, freeStarts, workingSpans, type SlotQuery } from '@/lib/server/slots';
import { addDays, dayBounds, isLocalDate, localDate, localTime, toInstant, weekdayOf } from '@/lib/server/time';

const date = '2027-03-01'; // a Monday
const hours: BusinessHours = { weekday: 1, closed: false, open: '09:00', close: '20:00' };
const query: SlotQuery = {
  date,
  hours,
  shifts: [{ start: '09:00', end: '11:00' }],
  timeOff: [],
  durationMinutes: 60,
  rules: { slotIntervalMinutes: 15, minNoticeHours: 2, windowDays: 60, changeCutoffHours: 24 },
  now: toInstant('2027-02-20', '12:00'),
};
const span = (start: string, end: string) => ({
  start: toInstant(date, start).getTime(),
  end: toInstant(date, end).getTime(),
});
const times = (starts: number[]) => starts.map((start) => localTime(new Date(start)));

describe('the studio clock', () => {
  it('is Istanbul, three hours ahead of UTC', () => {
    expect(toInstant(date, '09:00').toISOString()).toBe('2027-03-01T06:00:00.000Z');
    expect(localDate(new Date('2027-03-01T21:30:00Z'))).toBe('2027-03-02');
    expect(localTime(new Date('2027-03-01T21:30:00Z'))).toBe('00:30');
    expect(dayBounds(date).start.toISOString()).toBe('2027-02-28T21:00:00.000Z');
  });

  it('counts days and weekdays without a timezone slip', () => {
    expect(addDays('2027-02-28', 1)).toBe(date);
    expect(weekdayOf(date)).toBe(1);
    expect(weekdayOf('2027-03-07')).toBe(7);
    expect(isLocalDate('2027-02-29')).toBe(false);
    expect(isLocalDate('2028-02-29')).toBe(true);
  });
});

describe('slots', () => {
  it('follow the grid and end inside the shift', () => {
    expect(times(allowedStarts(query))).toEqual(['09:00', '09:15', '09:30', '09:45', '10:00']);
  });

  it('stay on the grid when a shift starts between two steps', () => {
    const shifts = [{ start: '09:10', end: '10:30' }];
    expect(times(allowedStarts({ ...query, shifts }))).toEqual(['09:15', '09:30']);
  });

  it('never leave the opening hours', () => {
    const shifts = [{ start: '07:00', end: '10:00' }];
    expect(times(allowedStarts({ ...query, shifts }))).toEqual(['09:00']);
    expect(allowedStarts({ ...query, hours: { ...hours, closed: true } })).toEqual([]);
  });

  it('keep out of a break but cross shifts that touch', () => {
    const apart = [{ start: '09:00', end: '09:45' }, { start: '10:15', end: '11:00' }];
    const touching = [{ start: '09:00', end: '09:30' }, { start: '09:30', end: '10:00' }];
    expect(allowedStarts({ ...query, shifts: apart })).toEqual([]);
    expect(times(allowedStarts({ ...query, shifts: touching }))).toEqual(['09:00']);
  });

  it('respect the notice, the past and the booking window', () => {
    expect(times(allowedStarts({ ...query, now: toInstant(date, '07:40') }))).toEqual(['09:45', '10:00']);
    expect(allowedStarts({ ...query, now: toInstant('2027-03-02', '08:00') })).toEqual([]);
    expect(allowedStarts({ ...query, now: toInstant(addDays(date, -60), '08:00') })).toHaveLength(5);
    expect(allowedStarts({ ...query, now: toInstant(addDays(date, -61), '08:00') })).toEqual([]);
  });

  it('avoid time off and other visits, and may touch them', () => {
    expect(times(allowedStarts({ ...query, timeOff: [span('09:00', '09:30')] }))).toEqual(['09:30', '09:45', '10:00']);
    expect(times(freeStarts(query, [span('10:00', '11:00')]))).toEqual(['09:00']);
  });
});

describe('available minutes', () => {
  it('take overlapping time off out once', () => {
    const spans = workingSpans(date, hours, [{ start: '09:00', end: '13:00' }, { start: '14:00', end: '18:00' }]);
    expect(availableMinutes(spans, [])).toBe(480);
    expect(availableMinutes(spans, [span('12:00', '15:00'), span('12:30', '14:30')])).toBe(360);
  });
});
