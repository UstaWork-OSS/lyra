import { db } from '@/lib/db';
import type { InviteStaffResponse, Lang, SessionUser } from '@/lib/contract';
import { lockStaff, recheckAccess } from './access';
import { recordAudit } from './audit';
import { sendNow } from './email-settings';
import { resetEmail } from './email-text';
import { AppError } from './errors';
import { failureReason } from './smtp';
import { hashToken, inviteUrl, newSecretToken } from './tokens';
import { transaction, type Db } from './transaction';

/** For a link that an administrator passes on by hand. */
export const PASSWORD_LINK_HOURS = 24;
const EMAILED_LINK_HOURS = 1;

async function newPasswordLink(tx: Db, userId: string, hours: number): Promise<InviteStaffResponse> {
  await tx.query('DELETE FROM password_resets WHERE user_id = $1 AND expires_at <= now()', [userId]);
  const token = newSecretToken();
  const { rows } = await tx.query<{ expires_at: Date }>(
    `INSERT INTO password_resets (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(hours => $3)) RETURNING expires_at`,
    [hashToken(token), userId, hours],
  );
  return { inviteUrl: inviteUrl(token), expiresAt: rows[0].expires_at.toISOString() };
}

/** Every open password link of a sign-in stops working. */
export async function dropPasswordLinks(tx: Db, userId: string): Promise<void> {
  await tx.query('DELETE FROM password_resets WHERE user_id = $1', [userId]);
}

/** A password link for a sign-in that belongs to no specialist; specialists get theirs with inviteStaff. */
export async function resetUserPassword(admin: SessionUser, userId: string): Promise<InviteStaffResponse> {
  return transaction(async (tx) => {
    await recheckAccess(tx, admin, 'admin');
    const { rows } = await tx.query<{ id: string; name: string }>(
      'SELECT id, name FROM users WHERE id = $1 AND staff_id IS NULL',
      [userId],
    );
    if (!rows[0]) throw new AppError('not_found');
    const link = await newPasswordLink(tx, rows[0].id, PASSWORD_LINK_HOURS);
    await recordAudit(tx, admin, 'invite_created', rows[0].name);
    return link;
  });
}

/**
 * Emails a link to whoever signs in with this address, if anyone does. It
 * never fails or tells: run it once the request is answered, so that neither
 * the answer nor its timing shows whether the account exists.
 */
export async function sendPasswordReset(email: string, lang: Lang): Promise<void> {
  try {
    const { rows } = await db().query<{ id: string; email: string }>(
      `SELECT u.id, u.email FROM users u LEFT JOIN staff s ON s.id = u.staff_id
       WHERE lower(u.email) = lower($1) AND (s.id IS NULL OR s.active)`,
      [email],
    );
    const user = rows.at(0);
    if (!user) return;
    const link = await transaction((tx) => newPasswordLink(tx, user.id, EMAILED_LINK_HOURS));
    await sendNow(user.email, (studio) => resetEmail(studio, lang, link.inviteUrl));
  } catch (error) {
    console.error('email: password link failed', failureReason(error));
  }
}

/** Uses up a password link and says whose it is. Null when the token is not one of these. */
export async function takePasswordLink(tx: Db, tokenHash: string): Promise<string | null> {
  const { rows } = await tx.query<{ user_id: string; staff_id: string | null }>(
    'SELECT r.user_id, u.staff_id FROM password_resets r JOIN users u ON u.id = r.user_id WHERE r.token_hash = $1',
    [tokenHash],
  );
  const link = rows.at(0);
  if (!link) return null;
  if (link.staff_id && !(await lockStaff(tx, link.staff_id)).active) throw new AppError('not_found');
  // Of two who open the same link at once, the second finds nothing left to delete.
  await tx.query('SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE', [link.user_id]);
  const used = await tx.query('DELETE FROM password_resets WHERE token_hash = $1 AND expires_at > now()', [tokenHash]);
  if (!used.rowCount) throw new AppError('not_found');
  return link.user_id;
}
