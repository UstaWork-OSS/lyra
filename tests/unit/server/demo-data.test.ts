import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyPassword } from '@/lib/server/password';
import { demoData, demoVisits } from '../../../scripts/demo-data.mjs';

function recorder() {
  const calls: { text: string; values: unknown[] }[] = [];
  const query = async (text: string, values: unknown[] = []) => {
    calls.push({ text, values });
    return { rows: [{ today: '2027-03-01' }] };
  };
  return { client: { query }, logins: () => calls.filter(({ text }) => text.includes('INTO users')) };
}

describe('demo data', () => {
  it('gives the same visits for the same day', () => {
    const ids = () => demoVisits('2027-03-01').map((visit) => visit.id);
    expect(ids()).toEqual(ids());
    expect(new Set(ids()).size).toBe(ids().length);
    expect(ids().length).toBeGreaterThan(100);
  });

  it('creates no sign-in without a whole account', async () => {
    for (const accounts of [{}, undefined, { admin: { email: 'ada@example.com' } }, { admin: 'ada@example.com' }]) {
      const { client, logins } = recorder();
      await demoData(client, accounts);
      expect(logins()).toEqual([]);
    }
  });

  it('keeps a password in the form that signing in reads', async () => {
    const { client, logins } = recorder();
    const password = randomBytes(12).toString('hex');
    await demoData(client, { admin: { email: 'Ada@example.com', password } });
    expect(logins()).toHaveLength(1);
    const { values } = logins()[0];
    expect(values).toContain('ada@example.com');
    expect(values).not.toContain(password);
    expect(await verifyPassword(password, String(values[4]))).toBe(true);
  });
});
