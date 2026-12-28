import { describe, expect, it } from 'vitest';
import { dayEntries, periodOf, statusActions, timeOffOn } from '@/app/(studio)/schedule/schedule-view';
import type { StaffBooking, TimeOff } from '@/lib/contract';

function visit(id: string, startsAt: string): StaffBooking {
  return {
    id,
    code: id,
    status: 'confirmed',
    serviceName: { en: 'Massage', tr: 'Masaj' },
    staffId: 's1',
    staffName: 'Deniz',
    clientId: 'c1',
    clientName: 'Ada',
    clientPhone: '',
    clientEmail: '',
    note: null,
    startsAt,
    endsAt: startsAt,
    priceKurus: 0,
    allowedStatuses: [],
  };
}

const off = (startsAt: string, endsAt: string): TimeOff => ({ id: 'o1', staffId: 's1', startsAt, endsAt, reason: null });

describe('periodOf', () => {
  it('is the day itself, or its week from Monday to Sunday', () => {
    expect(periodOf('day', '2026-12-31')).toEqual({ from: '2026-12-31', to: '2026-12-31' });
    expect(periodOf('week', '2026-12-31')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
    expect(periodOf('week', '2027-01-03').from).toBe('2026-12-28');
  });
});

describe('dayEntries', () => {
  it('takes the visits of the studio day, in order', () => {
    const bookings = [visit('late', '2026-12-28T15:00:00Z'), visit('early', '2026-12-28T06:00:00Z'), visit('next', '2026-12-28T21:30:00Z')];
    expect(dayEntries({ bookings, timeOff: [] }, '2026-12-28').visits.map(({ id }) => id)).toEqual(['early', 'late']);
  });

  it('does not carry time off that ends at midnight into the next day', () => {
    const timeOff = [off('2026-12-28T21:00:00Z', '2026-12-29T21:00:00Z')];
    const on = (day: string) => dayEntries({ bookings: [], timeOff }, day).timeOff.length;
    expect([on('2026-12-28'), on('2026-12-29'), on('2026-12-30')]).toEqual([0, 1, 0]);
  });
});

describe('timeOffOn', () => {
  it('gives the part of each day, and null for a whole one', () => {
    const days = off('2026-12-28T09:00:00Z', '2026-12-30T10:00:00Z');
    expect(timeOffOn(days, '2026-12-28')).toEqual({ start: '12:00', end: '24:00' });
    expect(timeOffOn(days, '2026-12-29')).toBeNull();
    expect(timeOffOn(days, '2026-12-30')).toEqual({ start: '00:00', end: '13:00' });
  });
});

describe('statusActions', () => {
  it('offers only what is allowed, cancelling last', () => {
    expect(statusActions({ allowedStatuses: ['cancelled', 'no_show', 'checked_in'] })).toEqual(['checked_in', 'no_show', 'cancelled']);
    expect(statusActions({ allowedStatuses: [] })).toEqual([]);
  });
});
