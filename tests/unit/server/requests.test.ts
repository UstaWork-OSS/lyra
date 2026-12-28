import { describe, expect, it } from 'vitest';
import { AppError } from '@/lib/server/errors';
import { clientAddress, isSameOrigin, readJson } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { allowedStatuses, canClientChange } from '@/lib/server/visit-rules';

const app = new URL('https://lyra.example');

describe('same-origin check', () => {
  it('accepts the public address and the host that was asked', () => {
    expect(isSameOrigin(new Headers({ origin: 'https://lyra.example' }), app)).toBe(true);
    expect(isSameOrigin(new Headers({ origin: 'http://127.0.0.1:3000', host: '127.0.0.1:3000' }), app)).toBe(true);
  });

  it('refuses another site, an opaque origin and no origin', () => {
    expect(isSameOrigin(new Headers({ origin: 'https://evil.example', host: 'lyra.example' }), app)).toBe(false);
    expect(isSameOrigin(new Headers({ origin: 'null' }), app)).toBe(false);
    expect(isSameOrigin(new Headers(), app)).toBe(false);
  });

  it('refuses the unencrypted version of an https address, even when the host matches', () => {
    for (const origin of ['http://lyra.example', 'http://LYRA.example', 'http://lyra.example:80']) {
      expect(isSameOrigin(new Headers({ origin, host: 'lyra.example' }), app), origin).toBe(false);
    }
    const withPort = new URL('https://lyra.example:8443');
    const headers = new Headers({ origin: 'http://lyra.example:8443', host: 'lyra.example:8443' });
    expect(isSameOrigin(headers, withPort)).toBe(false);
  });

  it('accepts another host only when it is the one that was asked', () => {
    const origin = 'https://preview.example';
    expect(isSameOrigin(new Headers({ origin, host: 'Preview.example' }), app)).toBe(true);
    expect(isSameOrigin(new Headers({ origin, host: 'other.example' }), app)).toBe(false);
    expect(isSameOrigin(new Headers({ origin }), app)).toBe(false);
  });

  it('works as before for an http address', () => {
    const local = new URL('http://localhost:3000');
    expect(isSameOrigin(new Headers({ origin: 'http://localhost:3000' }), local)).toBe(true);
    expect(isSameOrigin(new Headers({ origin: 'https://localhost:3000', host: 'localhost:3000' }), local)).toBe(true);
    expect(isSameOrigin(new Headers({ origin: 'http://evil.example', host: 'localhost:3000' }), local)).toBe(false);
  });

  it('asks the browser where a request without an origin came from', () => {
    expect(isSameOrigin(new Headers({ 'sec-fetch-site': 'same-origin' }), app)).toBe(true);
    expect(isSameOrigin(new Headers({ 'sec-fetch-site': 'cross-site' }), app)).toBe(false);
  });
});

describe('caller address', () => {
  const headers = new Headers({ 'x-forwarded-for': '1.1.1.1, 2.2.2.2' });
  it('ignores forwarding headers without a trusted proxy', () => {
    expect(clientAddress(headers, 0)).toBe('shared');
  });
  it('reads what the trusted proxy added, not what the caller wrote', () => {
    expect(clientAddress(headers, 1)).toBe('2.2.2.2');
    expect(clientAddress(new Headers({ 'x-forwarded-for': 'nonsense' }), 1)).toBe('shared');
    expect(clientAddress(headers, 5)).toBe('shared');
  });

  const from = (address: string) => clientAddress(new Headers({ 'x-forwarded-for': `9.9.9.9, ${address}` }), 1);

  it('is the same for every spelling and every host of one IPv6 /64', () => {
    const same = [
      '2001:db8:0:1::1',
      '2001:0db8:0000:0001:0000:0000:0000:0001',
      '2001:DB8:0:1::ABCD',
      '2001:db8::1:ffff:ffff:ffff:ffff',
      '2001:db8:0:1::192.0.2.1',
      '2001:db8:0:1::',
    ];
    for (const address of same) expect(from(address), address).toBe('2001:db8:0:1::/64');
  });

  it('differs between IPv6 networks', () => {
    const networks = ['2001:db8:0:1::1', '2001:db8:0:2::1', '2001:db8:1:1::1', '2001:db8::1', '::1', 'fe80::1'].map(from);
    expect(new Set(networks).size).toBe(networks.length);
    expect(networks).not.toContain('shared');
  });

  it('counts an IPv4-mapped address as its IPv4 address', () => {
    for (const address of ['::ffff:203.0.113.7', '::FFFF:cb00:7107', '0:0:0:0:0:ffff:cb00:7107', '::ffff:203.0.113.7%eth0']) {
      expect(from(address), address).toBe('203.0.113.7');
    }
    expect(from('::ffff:203.0.113.8')).toBe('203.0.113.8');
    expect(from('::ffff:0.0.0.1')).toBe('0.0.0.1');
  });

  it('does not change with a zone id', () => {
    for (const address of ['fe80::1%eth0', 'fe80::1%eth1', 'fe80::2%1']) expect(from(address), address).toBe(from('fe80::1'));
  });

  it('is shared when what the proxy added is not an address', () => {
    for (const address of ['', '2001:db8::1::2', '2001:db8:0:1', '[2001:db8::1]', '::ffff:999.0.0.1', '1.2.3.4:80', '%eth0']) {
      expect(from(address), address).toBe('shared');
    }
    expect(clientAddress(new Headers(), 1)).toBe('shared');
    expect(clientAddress(new Headers({ 'x-forwarded-for': '2001:db8::1' }), 0)).toBe('shared');
  });
});

describe('request body', () => {
  const post = (body: string, type = 'application/json') =>
    new Request(app, { method: 'POST', body, headers: { 'content-type': type } });

  it('reads JSON', async () => {
    expect(await readJson(post('{"a":1}'))).toEqual({ a: 1 });
  });
  it('refuses a large body with 413, and what is not JSON with 400', async () => {
    await expect(readJson(post(`"${'a'.repeat(17_000)}"`))).rejects.toMatchObject({ status: 413 });
    await expect(readJson(post('{'))).rejects.toMatchObject({ status: 400 });
    await expect(readJson(post('{}', 'text/plain'))).rejects.toMatchObject({ status: 400 });
  });
});

describe('input', () => {
  it('names every bad field at once', () => {
    const input = new Input({ name: 'a\r\nBcc: x', email: 'nope', title: { en: 'Hi' }, count: 1.5 });
    input.text('name', { max: 80 });
    input.email('email');
    input.localized('title', { max: 80 });
    input.integer('count', 0, 10);
    let caught: unknown;
    try {
      input.check();
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AppError);
    expect((caught as AppError).fields).toEqual({
      name: 'invalid',
      email: 'invalid',
      'title.tr': 'required',
      count: 'invalid',
    });
  });

  it('reads good values and nothing inherited', () => {
    const input = new Input({ email: ' Ada@Example.com ', phone: '+90 532 000 00 00' });
    expect(input.email('email')).toBe('ada@example.com');
    expect(input.phone('phone')).toBe('+90 532 000 00 00');
    expect(input.has('constructor')).toBe(false);
    expect(() => input.check()).not.toThrow();
  });
});

describe('visit rules', () => {
  const start = new Date('2027-03-01T10:00:00Z');
  const before = new Date('2027-03-01T09:00:00Z');
  const after = new Date('2027-03-01T10:00:00Z');

  it('allow an outcome only once the visit has started', () => {
    expect(allowedStatuses('confirmed', start, before)).toEqual(['checked_in', 'cancelled']);
    expect(allowedStatuses('confirmed', start, after)).toEqual(['checked_in', 'completed', 'no_show', 'cancelled']);
    expect(allowedStatuses('checked_in', start, after)).toEqual(['confirmed', 'completed', 'cancelled']);
    expect(allowedStatuses('completed', start, after)).toEqual(['checked_in']);
    expect(allowedStatuses('no_show', start, after)).toEqual(['confirmed']);
    expect(allowedStatuses('cancelled', start, after)).toEqual([]);
  });

  it('let a client change a confirmed visit up to the cutoff', () => {
    const cutoff = new Date('2027-02-28T10:00:00Z');
    expect(canClientChange('confirmed', start, 24, cutoff)).toBe(true);
    expect(canClientChange('confirmed', start, 24, new Date(cutoff.getTime() + 1))).toBe(false);
    expect(canClientChange('cancelled', start, 24, cutoff)).toBe(false);
    expect(canClientChange('confirmed', start, 0, start)).toBe(false);
  });
});
