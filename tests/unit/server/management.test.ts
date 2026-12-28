import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { phoneDigits } from '@/lib/server/clients';
import type { AppError } from '@/lib/server/errors';
import { Input } from '@/lib/server/input';
import { readSettings } from '@/lib/server/settings';
import { readStaff } from '@/lib/server/staff';

function problems(read: () => unknown) {
  try {
    read();
  } catch (error) {
    return (error as AppError).fields;
  }
  return undefined;
}

describe('studio settings', () => {
  const open = (weekday: number) => ({ weekday, closed: false, open: '09:00', close: '20:00' });
  const settings = {
    business: { name: 'Lyra', tagline: { en: 'Care', tr: 'Bakım' }, address: 'İstanbul', phone: null, email: null },
    hours: [...[1, 2, 3, 4, 5, 6].map(open), { weekday: 7, closed: true, open: null, close: null }],
    rules: { slotIntervalMinutes: 15, minNoticeHours: 2, windowDays: 60, changeCutoffHours: 24 },
  };
  const read = (change: object) => readSettings(new Input({ ...settings, ...change }));

  it('are read in weekday order, without anything extra', () => {
    expect(read({ hours: [...settings.hours].reverse(), timezone: 'UTC' })).toEqual(settings);
  });

  it('need every weekday once, and closing after opening', () => {
    expect(problems(() => read({ hours: settings.hours.slice(1) }))).toEqual({ hours: 'invalid' });
    expect(problems(() => read({ hours: [open(2), ...settings.hours.slice(1)] }))).toEqual({ hours: 'invalid' });
    const backward = [{ ...open(1), close: '09:00' }, ...settings.hours.slice(1)];
    expect(problems(() => read({ hours: backward }))).toEqual({ 'hours.0.close': 'invalid' });
  });

  it('refuse rules that would break the calendar', () => {
    expect(problems(() => read({ rules: { ...settings.rules, slotIntervalMinutes: 0, windowDays: 1000 } }))).toEqual({
      'rules.slotIntervalMinutes': 'invalid',
      'rules.windowDays': 'invalid',
    });
  });
});

describe('a specialist an admin saves', () => {
  const staff = { name: 'Elif Kaya', title: { en: '', tr: '' }, serviceIds: [randomUUID()], active: true };

  it('cannot be given a role or a sign-in this way', () => {
    expect(readStaff(new Input({ ...staff, role: 'admin', login: { role: 'admin' } }))).toEqual(staff);
  });

  it('needs real service ids', () => {
    expect(problems(() => readStaff(new Input({ ...staff, serviceIds: ['1'] })))).toEqual({ serviceIds: 'invalid' });
  });
});

describe('searching clients by phone', () => {
  it('looks at digits only, and only when a number was typed', () => {
    expect(phoneDigits('0532 111')).toBe('532111');
    expect(phoneDigits('+90 (532)')).toBe('90532');
    expect(phoneDigits('12')).toBeNull();
    expect(phoneDigits('Elif 2027')).toBeNull();
  });
});
