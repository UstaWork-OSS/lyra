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
