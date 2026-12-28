import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { db } from '@/lib/db';
import type { EmailSettingsInput, EmailSettingsResponse, EmailTestResponse, SessionUser } from '@/lib/contract';
import { appKey } from '@/lib/secret';
import { recheckAccess } from './access';
import { recordAudit } from './audit';
import { testEmail, type EmailText } from './email-text';
import { AppError, missingField } from './errors';
import type { Input } from './input';
import { failureReason, sendMail, type MailAccount } from './smtp';
import { loadSettings } from './studio';
import { transaction, type Db } from './transaction';

// A name with a dot whose last part starts with a letter, so never an IP address or localhost.
const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const CIPHER = 'aes-256-gcm';
const TAG = { authTagLength: 16 };

/** Kept as v1.iv.tag.text, each part in base64url. */
export function encryptPassword(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(CIPHER, appKey('smtp'), iv, TAG);
  const text = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', ...[iv, cipher.getAuthTag(), text].map((part) => part.toString('base64url'))].join('.');
}

export function decryptPassword(stored: string): string {
  const [version, ...parts] = stored.split('.');
  if (version !== 'v1' || parts.length !== 3) throw new Error('unknown password format');
  const [iv, tag, text] = parts.map((part) => Buffer.from(part, 'base64url'));
  const decipher = createDecipheriv(CIPHER, appKey('smtp'), iv, TAG).setAuthTag(tag);
  return Buffer.concat([decipher.update(text), decipher.final()]).toString('utf8');
}

export function readEmailSettings(input: Input): EmailSettingsInput {
  const host = input.text('host', { max: 253 }).toLowerCase();
  if (host && !HOST.test(host)) input.fail('host', 'invalid');
  const settings: EmailSettingsInput = {
    host,
    port: input.oneOf('port', [465, 587] as const),
    username: input.text('username', { max: 254 }),
    fromAddress: input.email('fromAddress'),
    reminderHours: input.integer('reminderHours', 1, 168),
  };
  if (input.has('password')) settings.password = input.password('password');
  input.check();
  return settings;
}

type Row = Omit<EmailSettingsInput, 'password'> & { encrypted: string };

async function findRow(on: Db): Promise<Row | null> {
  const { rows } = await on.query<Row>(
    `SELECT host, port, username, password_encrypted AS encrypted, from_address AS "fromAddress",
            reminder_hours AS "reminderHours" FROM email_settings`,
  );
  return rows.at(0) ?? null;
}

/** The mail account with its password, for sending only. Null when none is set up. */
export async function loadMailAccount(): Promise<(MailAccount & { fromAddress: string; reminderHours: number }) | null> {
  const row = await findRow(db());
  if (!row) return null;
  const { encrypted, ...account } = row;
  const password = decryptPassword(encrypted);
  return { ...account, password };
}

export async function getEmailSettings(on: Db = db()): Promise<EmailSettingsResponse> {
  const row = await findRow(on);
  const { rows } = await on.query<{ failed: number }>(
    `SELECT count(*)::integer AS failed FROM email_outbox
     WHERE status = 'failed' AND created_at > now() - interval '30 days'`,
  );
  // Named one by one, so the encrypted password can never slip into an answer.
  const settings = row && {
    host: row.host,
    port: row.port,
    username: row.username,
    fromAddress: row.fromAddress,
    reminderHours: row.reminderHours,
    hasPassword: true,
  };
  return { configured: settings !== null, settings, failedCount: rows[0].failed };
}

export async function hasMailAccount(): Promise<boolean> {
  const { rowCount } = await db().query('SELECT 1 FROM email_settings');
  return Boolean(rowCount);
}

/** The saved password only ever goes to the server and user name it was typed in for. */
export async function saveEmailSettings(admin: SessionUser, input: EmailSettingsInput): Promise<EmailSettingsResponse> {
  return transaction(async (tx) => {
    await recheckAccess(tx, admin, 'admin');
    if (input.password === undefined) {
      const { rows } = await tx.query<Pick<Row, 'host' | 'port' | 'username'>>(
        'SELECT host, port, username FROM email_settings FOR UPDATE',
      );
      const saved = rows.at(0);
      if (saved?.host !== input.host || saved.port !== input.port || saved.username !== input.username) {
        throw missingField('password');
      }
      await tx.query('UPDATE email_settings SET from_address = $1, reminder_hours = $2, updated_at = now()', [
        input.fromAddress,
        input.reminderHours,
      ]);
    } else {
      await tx.query(
        `INSERT INTO email_settings (host, port, username, from_address, reminder_hours, password_encrypted)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET host = excluded.host, port = excluded.port, username = excluded.username,
           from_address = excluded.from_address, reminder_hours = excluded.reminder_hours,
           password_encrypted = excluded.password_encrypted, updated_at = now()`,
        [
          input.host,
          input.port,
          input.username,
          input.fromAddress,
          input.reminderHours,
          encryptPassword(input.password),
        ],
      );
    }
    await recordAudit(tx, admin, 'email_settings_changed', input.host);
    return getEmailSettings(tx);
  });
}

/** Forgets the account. What was still waiting is dropped, so it cannot go out much later from another one. */
export async function deleteEmailSettings(admin: SessionUser): Promise<void> {
  await transaction(async (tx) => {
    await recheckAccess(tx, admin, 'admin');
    const { rows } = await tx.query<{ host: string }>('DELETE FROM email_settings RETURNING host');
    if (!rows[0]) return;
    await tx.query(`UPDATE email_outbox SET status = 'skipped' WHERE status = 'pending'`);
    await recordAudit(tx, admin, 'email_settings_changed', rows[0].host);
  });
}

/** Sends one email that is not about a visit, without the outbox and in one try. */
export async function sendNow(to: string, compose: (studio: string) => EmailText): Promise<void> {
  const account = await loadMailAccount();
  if (!account) throw new AppError('email_not_configured');
  const { name } = (await loadSettings(db())).business;
  await sendMail(account, { id: randomUUID(), fromName: name, fromAddress: account.fromAddress, to, ...compose(name) });
}

export async function sendTestEmail(user: SessionUser): Promise<EmailTestResponse> {
  try {
    await sendNow(user.email, testEmail);
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('email: test failed', failureReason(error));
    throw new AppError('email_failed');
  }
  return { sentTo: user.email };
}
