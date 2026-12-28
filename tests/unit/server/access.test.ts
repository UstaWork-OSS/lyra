import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { SessionUser } from '@/lib/contract';
import { authorize, staffScope } from '@/lib/server/access';
import { hashPassword, verifyPassword } from '@/lib/server/password';
import { hashToken, newSecretToken } from '@/lib/server/tokens';

const staff: SessionUser = { id: randomUUID(), name: 'Elif', email: 'elif@example.com', role: 'staff', staffId: randomUUID() };
const admin: SessionUser = { id: randomUUID(), name: 'Ada', email: 'ada@example.com', role: 'admin', staffId: null };

describe('role checks', () => {
  it('ask for a session first, then for the role', () => {
    expect(() => authorize(null, 'anyone')).toThrow('unauthenticated');
    expect(() => authorize(null, 'admin')).toThrow('unauthenticated');
    expect(() => authorize(staff, 'admin')).toThrow('forbidden');
    expect(authorize(staff, 'anyone')).toBe(staff);
    expect(authorize(admin, 'admin')).toBe(admin);
  });

  it('give staff their own records', () => {
    expect(staffScope(staff, null)).toBe(staff.staffId);
    expect(staffScope(staff, staff.staffId)).toBe(staff.staffId);
  });

  it("refuse staff another specialist's records", () => {
    expect(() => staffScope(staff, randomUUID())).toThrow('forbidden');
    expect(() => staffScope({ ...staff, staffId: null }, null)).toThrow('forbidden');
    expect(() => staffScope({ ...staff, staffId: null }, randomUUID())).toThrow('forbidden');
  });

  it('let an admin name anyone or no one', () => {
    const someone = randomUUID();
    expect(staffScope(admin, someone)).toBe(someone);
    expect(staffScope(admin, null)).toBeNull();
  });
});

describe('session and invite tokens', () => {
  it('are random and stored only as a hash', () => {
    const token = newSecretToken();
    expect(newSecretToken()).not.toBe(token);
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).not.toContain(token);
  });
});

describe('passwords', () => {
  it('match only what was typed, and are salted', async () => {
    const password = randomBytes(12).toString('hex');
    const stored = await hashPassword(password);
    expect(stored).not.toContain(password);
    expect(await hashPassword(password)).not.toBe(stored);
    expect(await verifyPassword(password, stored)).toBe(true);
    expect(await verifyPassword(`${password}x`, stored)).toBe(false);
    expect(await verifyPassword(password, null)).toBe(false);
    expect(await verifyPassword(password, 'nonsense')).toBe(false);
  });
});
