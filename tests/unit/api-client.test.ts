import { afterEach, describe, expect, it, vi } from 'vitest';
import { affectedVisits, api, ApiFailure, errorMessage, failureCode, fieldMessages } from '@/lib/api-client';
import { words } from '@/lib/copy';

const answer = (response: Response) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
const failureOf = (call: Promise<unknown>) =>
  call.then(
    () => null,
    (error: unknown) => error,
  );

afterEach(() => vi.unstubAllGlobals());

describe('api', () => {
  it('gives the body, and nothing for a 204', async () => {
    answer(Response.json({ days: [] }));
    expect(await api('/api/availability/days')).toEqual({ days: [] });
    answer(new Response(null, { status: 204 }));
    expect(await api<void>('/api/auth/signout', { method: 'POST' })).toBeUndefined();
  });

  it('keeps the agreed code and the refused fields', async () => {
    answer(Response.json({ error: { code: 'invalid_input', fields: { email: 'required' } } }, { status: 400 }));
    const error = await failureOf(api('/api/bookings', { method: 'POST', body: {} }));
    expect(error).toBeInstanceOf(ApiFailure);
    expect(failureCode(error)).toBe('invalid_input');
    expect(fieldMessages(error, 'tr')).toEqual({ email: words.tr.fieldErrors.required });
  });

  it('carries the visits a refused change still asks about', async () => {
    const visits = [{ booking: { id: 'a' }, specialists: [] }];
    answer(Response.json({ error: { code: 'has_bookings', visits } }, { status: 409 }));
    expect(affectedVisits(await failureOf(api('/api/staff/availability', { method: 'PUT', body: {} })))).toEqual(visits);
    answer(Response.json({ error: { code: 'has_bookings' } }, { status: 409 }));
    expect(affectedVisits(await failureOf(api('/api/admin/staff/a', { method: 'PATCH', body: {} })))).toEqual([]);
    expect(affectedVisits(new Error('other'))).toEqual([]);
  });

  it('says server_error for an answer that is not agreed', async () => {
    answer(new Response('<h1>Bad gateway</h1>', { status: 502 }));
    expect(failureCode(await failureOf(api('/api/studio')))).toBe('server_error');
    answer(Response.json({ error: { code: 'toString' } }, { status: 500 }));
    expect(failureCode(await failureOf(api('/api/studio')))).toBe('server_error');
  });

  it('says network when there is no answer, in the chosen language', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('failed')));
    const error = await failureOf(api('/api/studio'));
    expect(errorMessage(error, 'en')).toBe(words.en.errors.network);
    expect(errorMessage(error, 'tr')).toBe(words.tr.errors.network);
  });
});
