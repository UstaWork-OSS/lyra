import { describe, expect, it } from 'vitest';
import { checkDetails } from '@/app/book/details';
import { dayRanges } from '@/lib/free-days';

describe('dayRanges', () => {
  it('asks once for a window that fits one request', () => {
    expect(dayRanges('2026-12-28', '2027-02-26')).toEqual([{ from: '2026-12-28', to: '2027-02-26' }]);
  });

  it('splits a longer window without a gap or an overlap', () => {
    expect(dayRanges('2026-01-01', '2026-03-31')).toEqual([
      { from: '2026-01-01', to: '2026-03-03' },
      { from: '2026-03-04', to: '2026-03-31' },
    ]);
  });
});

describe('checkDetails', () => {
  const good = { name: 'Ada Example', email: 'ada@example.com', phone: '+90 (212) 000 00 00', note: '' };

  it('accepts complete details without a note', () => {
    expect(checkDetails(good)).toEqual({});
  });

  it('names what is missing', () => {
    expect(checkDetails({ name: ' ', email: '', phone: '', note: '' })).toEqual({ name: 'required', email: 'required', phone: 'required' });
  });

  it('refuses an email or phone that cannot be right', () => {
    expect(checkDetails({ ...good, email: 'ada@example', phone: '12345' })).toEqual({ email: 'invalid', phone: 'invalid' });
    expect(checkDetails({ ...good, phone: 'call me 02120000000' })).toEqual({ phone: 'invalid' });
  });
});
