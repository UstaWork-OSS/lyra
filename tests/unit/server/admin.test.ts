import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { BusinessHours } from '@/lib/contract';
import type { Candidate } from '@/lib/server/availability';
import { readService } from '@/lib/server/catalog';
import { occupancy, staffDay, summarize } from '@/lib/server/dashboard';
import type { AppError } from '@/lib/server/errors';
import { Input } from '@/lib/server/input';
import { toInstant } from '@/lib/server/time';

describe('a day on the dashboard', () => {
  it('counts completed visits as revenue and open ones as expected', () => {
    const day = summarize([
      { status: 'completed', visits: 2, kurus: 370_000 },
      { status: 'confirmed', visits: 1, kurus: 95_000 },
      { status: 'checked_in', visits: 1, kurus: 75_000 },
      { status: 'no_show', visits: 1, kurus: 120_000 },
      { status: 'cancelled', visits: 3, kurus: 480_000 },
    ]);
    expect(day).toMatchObject({ revenueKurus: 370_000, expectedKurus: 170_000, bookingCount: 5 });
    expect(day.statusCounts).toEqual({ completed: 2, confirmed: 1, checked_in: 1, no_show: 1, cancelled: 3 });
    expect(summarize([]).statusCounts.confirmed).toBe(0);
  });

  it('keeps occupancy between 0 and 100, also without any shift', () => {
    expect(occupancy(120, 480).percent).toBe(25);
    expect(occupancy(600, 480).percent).toBe(100);
    expect(occupancy(0, 0).percent).toBe(0);
    expect(occupancy(60, 0).percent).toBe(100);
  });

  it('takes only the visits, shifts and time off of that date', () => {
    const date = '2027-03-01';
    const span = (day: string, start: string, end: string) => ({
      start: toInstant(day, start).getTime(),
      end: toInstant(day, end).getTime(),
    });
    const hours: BusinessHours[] = [{ weekday: 1, closed: false, open: '09:00', close: '20:00' }];
    const one: Candidate = {
      id: randomUUID(),
      shifts: [{ weekday: 1, start: '09:00', end: '13:00' }, { weekday: 2, start: '09:00', end: '18:00' }],
      timeOff: [span(date, '12:00', '13:00')],
      visits: [span(date, '09:00', '10:30'), span('2027-03-02', '09:00', '10:00')],
    };
    expect(staffDay(one, hours, date)).toEqual({ bookingCount: 1, bookedMinutes: 90, availableMinutes: 180, percent: 50 });
  });
});

describe('a service an admin saves', () => {
  const service = {
    categoryId: randomUUID(),
    name: { en: 'Facial', tr: 'Yüz Bakımı' },
    description: { en: '', tr: '' },
    durationMinutes: 30,
    priceKurus: 95_000,
    active: true,
  };

  it('keeps the agreed fields and nothing else', () => {
    expect(readService(new Input({ ...service, id: randomUUID(), createdAt: 'now' }))).toEqual(service);
  });

  it('needs both languages, whole kuruş and a sane duration', () => {
    let fields: AppError['fields'];
    try {
      readService(new Input({ ...service, name: { en: 'Facial', tr: ' ' }, priceKurus: 9.5, durationMinutes: 0 }));
    } catch (error) {
      fields = (error as AppError).fields;
    }
    expect(fields).toEqual({ 'name.tr': 'required', priceKurus: 'invalid', durationMinutes: 'invalid' });
  });
});
