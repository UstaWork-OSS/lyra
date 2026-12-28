import { describe, expect, it } from 'vitest';
import { choiceOf, colleagueValue, withAsked } from '@/app/(studio)/availability/staff-visits';
import type { AffectedVisit } from '@/lib/contract';

function affected(id: string, hour: string, colleagues: string[] = []): AffectedVisit {
  return {
    booking: {
      id,
      code: id.toUpperCase(),
      status: 'confirmed',
      serviceName: { en: 'Massage', tr: 'Masaj' },
      staffId: 'own',
      staffName: 'Selin',
      clientId: 'client',
      clientName: 'Deniz',
      clientPhone: '',
      clientEmail: 'deniz@studio.example',
      note: null,
      startsAt: `2026-12-29T${hour}:00:00Z`,
      endsAt: `2026-12-29T${hour}:30:00Z`,
      priceKurus: 95000,
      allowedStatuses: [],
    },
    specialists: colleagues.map((colleague) => ({ id: colleague, name: colleague })),
  };
}

describe('choiceOf', () => {
  const visit = affected('a', '08', ['ece']);

  it('reads what was picked for a visit', () => {
    expect(choiceOf(visit, 'keep')).toEqual({ bookingId: 'a', action: 'keep' });
    expect(choiceOf(visit, 'cancel')).toEqual({ bookingId: 'a', action: 'cancel' });
    expect(choiceOf(visit, colleagueValue('ece'))).toEqual({ bookingId: 'a', action: 'reassign', staffId: 'ece' });
  });

  it('has no choice without a pick or once the colleague is not free any more', () => {
    expect(choiceOf(visit, undefined)).toBeNull();
    expect(choiceOf(visit, '')).toBeNull();
    expect(choiceOf(affected('a', '08'), colleagueValue('ece'))).toBeNull();
  });
});

describe('withAsked', () => {
  it('renews the visits asked about, adds new ones and keeps the rest, the earliest first', () => {
    const shown = [affected('a', '08', ['ece']), affected('b', '10')];
    const result = withAsked(shown, [affected('c', '09'), affected('a', '08', ['can'])]);
    expect(result.map(({ booking }) => booking.id)).toEqual(['a', 'c', 'b']);
    expect(result[0].specialists.map(({ id }) => id)).toEqual(['can']);
  });
});
