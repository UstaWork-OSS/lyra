import { randomBytes, randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/lib/db';
import type { SessionUser } from '@/lib/contract';
import { acceptInvite, inviteStaff, revokeInvite, signIn } from '@/lib/server/accounts';
import { createCategory, createService, deleteCategory, updateCategory, updateService } from '@/lib/server/catalog';
import { eraseClient, updateClient } from '@/lib/server/clients';
import { deleteEmailSettings, saveEmailSettings } from '@/lib/server/email-settings';
import { missingField } from '@/lib/server/errors';
import { hashPassword } from '@/lib/server/password';
import { resetUserPassword, sendPasswordReset } from '@/lib/server/password-reset';
import { saveSettings } from '@/lib/server/settings';
import { createStaff, updateRole, updateStaff } from '@/lib/server/staff';
import { hashToken, newSecretToken } from '@/lib/server/tokens';
import type { FakeDb } from './fake-db';

vi.mock('@/lib/db', async () => {
  const fake = new (await import('./fake-db')).FakeDb();
  return { db: () => fake };
});
vi.mock('next/headers', () => ({ cookies: vi.fn() }));

const database = db() as unknown as FakeDb;
const admin: SessionUser = { id: randomUUID(), name: 'Ada', email: 'ada@example.com', role: 'admin', staffId: null };
const elif = { id: randomUUID(), name: 'Elif', active: true };
const expiry = [{ expires_at: new Date('2027-03-01T06:00:00Z') }];

const ACTOR = /SELECT u\.id, COALESCE.*\n\s*FROM users u LEFT JOIN/;
const STAFF = /FROM staff WHERE id = \$1 FOR NO KEY UPDATE/;
const SIGN_IN_ROLE = /SELECT role FROM users WHERE staff_id/;
const SESSION = /FROM sessions x/;
const AUDIT = /INSERT INTO audit_log/;
const WRITES = /^\s*(INSERT|UPDATE|DELETE)/;
const LINK = /FROM password_resets r/;
const USED = /DELETE FROM password_resets WHERE token_hash/;

beforeEach(() => {
  vi.stubEnv('APP_URL', 'https://studio.example');
  vi.stubEnv('APP_SECRET', randomBytes(24).toString('hex'));
});

describe('a link made by an administrator', () => {
  it('leaves the role of someone who already signs in, and works for a day', async () => {
    database.reset([[ACTOR, [admin]], [STAFF, [elif]], [SIGN_IN_ROLE, [{ role: 'staff' }]], [/INSERT INTO invites/, expiry]]);
    const { inviteUrl } = await inviteStaff(admin, elif.id, 'elif@example.com', 'admin');
    const [[, , role, stored, hours]] = database.valuesOf(/INSERT INTO invites/);
    expect([role, hours]).toEqual(['staff', 24]);
    expect(database.valuesOf(/UPDATE users/)).toEqual([]);
    expect(stored).toBe(hashToken(inviteUrl.split('#')[1]));
  });

  it('gives a first invitation the role that was asked for', async () => {
    database.reset([[ACTOR, [admin]], [STAFF, [elif]], [/INSERT INTO invites/, expiry]]);
    await inviteStaff(admin, elif.id, 'elif@example.com', 'admin');
    const [[, , role, , hours]] = database.valuesOf(/INSERT INTO invites/);
    expect([role, hours]).toEqual(['admin', 168]);
  });

  it('can be made for a sign-in without a specialist, and for no other', async () => {
    const other = { id: randomUUID(), name: 'Deniz' };
    database.reset([[ACTOR, [admin]], [/staff_id IS NULL/, [other]], [/INSERT INTO password_resets/, expiry]]);
    expect((await resetUserPassword(admin, other.id)).inviteUrl).toMatch(/^https:\/\/studio\.example\/invite#/);
    expect(database.valuesOf(/INSERT INTO password_resets/)[0].slice(1)).toEqual([other.id, 24]);
    database.reset([[ACTOR, [admin]]]);
    await expect(resetUserPassword(admin, elif.id)).rejects.toThrow('not_found');
  });
});

describe('an administrator whose rights were taken away meanwhile', () => {
  const input = { name: 'Elif', title: { en: '', tr: '' }, serviceIds: [], active: true };
  const mail = { host: 'smtp.example.com', port: 587 as const, username: 'lyra', fromAddress: 'a@lyra.example', reminderHours: 24 };
  const [id, name] = [randomUUID(), { en: 'Massage', tr: 'Masaj' }];
  const category = { name, sortOrder: 1 };
  const service = { categoryId: id, name, description: name, durationMinutes: 30, priceKurus: 100, active: false };
  const settings = {
    business: { name: 'Lyra', tagline: name, address: 'İstanbul', phone: null, email: null },
    hours: [],
    rules: { slotIntervalMinutes: 15, minNoticeHours: 2, windowDays: 60, changeCutoffHours: 24 },
  };
  const changes: [string, () => Promise<unknown>][] = [
    ['invite', () => inviteStaff(admin, elif.id, 'elif@example.com', 'admin')],
    ['revoke', () => revokeInvite(admin, elif.id)],
    ['role', () => updateRole(admin, elif.id, 'admin')],
    ['staff', () => updateStaff(admin, elif.id, input)],
    ['new staff', () => createStaff(admin, input)],
    ['password link', () => resetUserPassword(admin, elif.id)],
    ['mail account', () => saveEmailSettings(admin, mail)],
    ['mail account removal', () => deleteEmailSettings(admin)],
    ['new category', () => createCategory(admin, category)],
    ['category', () => updateCategory(admin, id, category)],
    ['category removal', () => deleteCategory(admin, id)],
    ['new service', () => createService(admin, service)],
    ['service', () => updateService(admin, id, service)],
    ['client', () => updateClient(admin, id, { name: 'Derya', email: 'derya@example.com', phone: '05320000000' })],
    ['client erasure', () => eraseClient(admin, id)],
    ['settings', () => saveSettings(admin, settings)],
  ];

  it.each(changes)('cannot finish a change: %s', async (_name, change) => {
    for (const actor of [[{ ...admin, role: 'staff', staffId: elif.id }], []]) {
      database.reset([[ACTOR, actor], [STAFF, [elif]]]);
      await expect(change()).rejects.toThrow('forbidden');
      expect(database.valuesOf(WRITES)).toEqual([]);
    }
  });
});

describe('the saved mail account', () => {
  const saved = { host: 'smtp.example.com', port: 587 as const, username: 'lyra' };
  const input = { ...saved, fromAddress: 'hello@lyra.example', reminderHours: 12 };
  const answers = (): void =>
    database.reset([[ACTOR, [admin]], [/FOR UPDATE/, [saved]], [/AS failed/, [{ failed: 0 }]]]);

  it('needs its password again when the server, port or user name changes', async () => {
    for (const change of [{ host: 'smtp.evil.example' }, { port: 465 as const }, { username: 'other' }]) {
      answers();
      const { fields } = missingField('password');
      await expect(saveEmailSettings(admin, { ...input, ...change })).rejects.toMatchObject({ fields });
      expect(database.valuesOf(WRITES)).toEqual([]);
    }
  });

  it('keeps it when only the sender or the reminder changes', async () => {
    answers();
    await saveEmailSettings(admin, input);
    expect(database.valuesOf(/UPDATE email_settings/)).toEqual([['hello@lyra.example', 12]]);
  });
});

describe('signing in', () => {
  const user: SessionUser = { ...admin, name: 'Elif', email: 'elif@example.com', role: 'staff', staffId: elif.id };
  const link = { user_id: user.id, staff_id: elif.id };
  const typed = randomBytes(12).toString('hex');
  const accept = () => acceptInvite(newSecretToken(), typed);

  it('is recorded with the name, never the email', async () => {
    const row = { id: user.id, password_hash: await hashPassword(typed) };
    database.reset([[/SELECT u\.id, u\.password_hash/, [row]], [/FOR SHARE/, [{}]], [SESSION, [user]]]);
    await signIn(user.email, typed);
    expect(database.valuesOf(AUDIT)).toEqual([[user.id, 'Elif', 'signed_in', 'Elif']]);
    await expect(signIn(user.email, `${typed}x`)).rejects.toThrow('invalid_credentials');
    expect(database.valuesOf(AUDIT)).toHaveLength(1);
  });

  it('with a password link ends older sessions and is recorded', async () => {
    database.reset([[LINK, [link]], [STAFF, [elif]], [USED, [{}]], [SESSION, [user]]]);
    await accept();
    expect(database.valuesOf(/DELETE FROM sessions WHERE user_id = \$1$/)).toEqual([[user.id]]);
    expect(database.valuesOf(AUDIT)).toEqual([[user.id, 'Elif', 'password_set', 'Elif']]);
  });

  it('does not work with a link that is unknown, used up or of someone who left', async () => {
    database.reset([]);
    await expect(accept()).rejects.toThrow('not_found');
    database.reset([[LINK, [link]], [STAFF, [elif]]]);
    await expect(accept()).rejects.toThrow('not_found');
    database.reset([[LINK, [link]], [STAFF, [{ ...elif, active: false }]]]);
    await expect(accept()).rejects.toThrow('not_found');
  });

  it('tells and stores nothing when nobody has the email that asks for a link', async () => {
    database.reset([]);
    await expect(sendPasswordReset('nobody@example.com', 'en')).resolves.toBeUndefined();
    expect(database.valuesOf(WRITES)).toEqual([]);
  });
});
