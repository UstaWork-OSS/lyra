import { describe, expect, it } from 'vitest';
import { isStale, retryAfter } from '@/lib/server/email-dispatcher';
import { visitEmail, type VisitEmail } from '@/lib/server/email-text';

const visit: VisitEmail = {
  kind: 'confirmation',
  lang: 'en',
  studio: { name: 'Lyra Studio', address: 'Nişantaşı, İstanbul', phone: null },
  clientName: 'Ada Yılmaz',
  serviceName: 'Signature Skin Care',
  staffName: 'Elif Kaya',
  startsAt: new Date('2027-03-01T06:00:00Z'),
  priceKurus: 185_000,
  code: 'ABCDEFGH23',
  manageUrl: 'https://lyra.example/manage#token',
  changeUntil: new Date('2027-02-28T06:00:00Z'),
};

describe('an email about a visit', () => {
  it('has the details in English, in Istanbul time', () => {
    const { subject, text } = visitEmail(visit);
    expect(subject).toBe('Lyra Studio: Your visit is confirmed');
    expect(text).toContain('Hello Ada Yılmaz,');
    expect(text).toMatch(/1 March 2027.*09:00/);
    expect(text).toContain('₺1,850 (paid at the studio)');
    expect(text).toContain(visit.code);
    expect(text).toContain(visit.manageUrl);
  });

  it('has them in Turkish', () => {
    const { subject, text } = visitEmail({ ...visit, lang: 'tr', kind: 'reminder' });
    expect(subject).toBe('Lyra Studio: Randevu hatırlatması');
    expect(text).toMatch(/1 Mart 2027.*09:00/);
    expect(text).toContain('₺1.850 (stüdyoda ödenir)');
  });

  it('offers no change after the cutoff, and no link once cancelled', () => {
    expect(visitEmail({ ...visit, changeUntil: null }).text).not.toContain('move or cancel');
    expect(visitEmail({ ...visit, kind: 'cancellation' }).text).not.toContain(visit.manageUrl);
  });

  it('does not carry a link someone typed as their name', () => {
    expect(visitEmail({ ...visit, clientName: 'Win at https://evil.example' }).text).not.toContain('evil');
  });
});

describe('sending', () => {
  const now = new Date('2027-02-28T12:00:00Z');
  const state = { status: 'confirmed' as const, startsAt: visit.startsAt, moved: false, email: 'ada@example.com' };

  it('skips what no longer holds', () => {
    expect(isStale('reminder', state, now)).toBe(false);
    expect(isStale('reminder', { ...state, status: 'cancelled' }, now)).toBe(true);
    expect(isStale('reminder', { ...state, moved: true }, now)).toBe(true);
    expect(isStale('reminder', state, visit.startsAt)).toBe(true);
    expect(isStale('confirmation', { ...state, status: 'cancelled' }, now)).toBe(true);
    expect(isStale('cancellation', { ...state, status: 'cancelled' }, now)).toBe(false);
    expect(isStale('confirmation', { ...state, email: '' }, now)).toBe(true);
  });

  it('tries again a few times, and not at all for an address that is refused', () => {
    expect(retryAfter(1, 'timeout')).toBe(1);
    expect(retryAfter(4, 'timeout')).toBe(120);
    expect(retryAfter(5, 'timeout')).toBeNull();
    expect(retryAfter(1, 'RCPT 550')).toBeNull();
    expect(retryAfter(1, 'RCPT 450')).toBe(1);
  });
});
