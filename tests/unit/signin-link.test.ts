import { describe, expect, it } from 'vitest';
import { safeNext, signInHref } from '@/lib/signin-link';

describe('safeNext', () => {
  it('keeps a page of the studio with its query', () => {
    expect(safeNext('/admin')).toBe('/admin');
    expect(safeNext('/availability?staff=7')).toBe('/availability?staff=7');
  });

  it('goes to the schedule for anything else', () => {
    const refused = [
      null,
      undefined,
      '',
      'admin',
      '/',
      '/signin',
      '/administrator',
      'https://evil.example/admin',
      '//evil.example/admin',
      '/\\evil.example/admin',
      '/.//evil.example/admin',
      '/admin/..//evil.example',
      'javascript:alert(1)',
    ];
    for (const next of refused) expect(safeNext(next), String(next)).toBe('/schedule');
  });
});

describe('signInHref', () => {
  it('carries the page to come back to', () => {
    expect(signInHref('/availability?staff=7')).toBe('/signin?next=%2Favailability%3Fstaff%3D7');
  });
});
