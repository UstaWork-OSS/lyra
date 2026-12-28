import { db } from '@/lib/db';
import type { InviteStaffResponse, Role, SessionUser } from '@/lib/contract';
import { lockAdmins, lockStaff, lockTeam, type StaffRow } from './access';
import { recordAudit, type Actor } from './audit';
import { AppError, pgCode } from './errors';
import { hashPassword, verifyPassword } from './password';
import { dropPasswordLinks, PASSWORD_LINK_HOURS, takePasswordLink } from './password-reset';
import { openSession, type OpenedSession } from './session';
import { hashToken, inviteUrl, newSecretToken } from './tokens';
import { transaction, type Db } from './transaction';

const UNIQUE_VIOLATION = '23505';
const INVITE_HOURS = 7 * 24;

/** Runs a write to users or clients; the only thing two of them can clash on here is the email. */
export async function withFreeEmail<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (error) {
    throw pgCode(error) === UNIQUE_VIOLATION ? new AppError('email_in_use') : error;
  }
}

export async function isSetupNeeded(on: Db = db()): Promise<boolean> {
  const { rowCount } = await on.query(`SELECT 1 FROM users WHERE role = 'admin' LIMIT 1`);
  return rowCount === 0;
}

export async function createFirstAdmin(name: string, email: string, password: string): Promise<OpenedSession> {
  if (!(await isSetupNeeded())) throw new AppError('setup_done');
  const passwordHash = await hashPassword(password);
  return transaction(async (tx) => {
    await lockAdmins(tx);
    if (!(await isSetupNeeded(tx))) throw new AppError('setup_done');
    const { rows } = await withFreeEmail(
      tx.query<{ id: string }>(
        `INSERT INTO users (name, email, role, password_hash) VALUES ($1, $2, 'admin', $3) RETURNING id`,
        [name, email, passwordHash],
      ),
    );
    await recordAudit(tx, { id: rows[0].id, name }, 'admin_created', name);
    return openSession(tx, rows[0].id);
  });
}

export async function signIn(email: string, password: string): Promise<OpenedSession> {
  const { rows } = await db().query<{ id: string; password_hash: string }>(
    `SELECT u.id, u.password_hash FROM users u LEFT JOIN staff s ON s.id = u.staff_id
     WHERE lower(u.email) = lower($1) AND (s.id IS NULL OR s.active)`,
    [email],
  );
  const known = rows.at(0);
  const valid = await verifyPassword(password, known?.password_hash ?? null);
  if (!known || !valid) throw new AppError('invalid_credentials');
  return transaction(async (tx) => {
    // The password may have been replaced while it was being checked.
    const current = await tx.query('SELECT 1 FROM users WHERE id = $1 AND password_hash = $2 FOR SHARE', [
      known.id,
      known.password_hash,
    ]);
    if (!current.rowCount) throw new AppError('invalid_credentials');
    const session = await openSession(tx, known.id);
    await recordAudit(tx, session.user, 'signed_in', session.user.name);
    return session;
  });
}

/** Refuses to go on when nobody else could manage the studio. The caller holds lockAdmins. */
export async function requireAnotherAdmin(tx: Db, userId: string): Promise<void> {
  const { rowCount } = await tx.query(
    `SELECT 1 FROM users u LEFT JOIN staff s ON s.id = u.staff_id
     WHERE u.role = 'admin' AND u.id <> $1 AND (s.id IS NULL OR s.active) LIMIT 1`,
    [userId],
  );
  if (!rowCount) throw new AppError('last_admin');
}

/** Changes the role of a locked specialist's sign-in. False when they have none yet. */
export async function setRole(tx: Db, actor: Actor, staff: StaffRow, role: Role): Promise<boolean> {
  const { rows } = await tx.query<{ id: string; role: Role }>('SELECT id, role FROM users WHERE staff_id = $1', [
    staff.id,
  ]);
  const user = rows.at(0);
  if (!user) return false;
  if (user.role === role) return true;
  if (user.role === 'admin') await requireAnotherAdmin(tx, user.id);
  await tx.query('UPDATE users SET role = $2 WHERE id = $1', [user.id, role]);
  await recordAudit(tx, actor, 'role_changed', staff.name);
  return true;
}

/** Ends a specialist's open invite. False when there was none. */
export async function revokePending(tx: Db, staffId: string): Promise<boolean> {
  const { rowCount } = await tx.query(
    'UPDATE invites SET revoked_at = now() WHERE staff_id = $1 AND accepted_at IS NULL AND revoked_at IS NULL',
    [staffId],
  );
  return Boolean(rowCount);
}

/**
 * Makes the link a specialist sets their password with, replacing an earlier
 * one. The role counts only for someone who has no sign-in yet. Who already
 * signs in gets a password link: it works for a shorter time and leaves the
 * role as it is, whatever the page that asked still showed.
 */
export async function inviteStaff(
  admin: SessionUser,
  staffId: string,
  email: string,
  role: Role,
): Promise<InviteStaffResponse> {
  return transaction(async (tx) => {
    const staff = await lockTeam(tx, admin, staffId);
    if (!staff.active) throw new AppError('invalid_transition');
    const taken = await tx.query(
      'SELECT 1 FROM users WHERE lower(email) = lower($1) AND staff_id IS DISTINCT FROM $2::uuid',
      [email, staff.id],
    );
    if (taken.rowCount) throw new AppError('email_in_use');
    const { rows: signIns } = await tx.query<{ role: Role }>('SELECT role FROM users WHERE staff_id = $1', [staff.id]);
    const current = signIns.at(0);
    await revokePending(tx, staff.id);
    const token = newSecretToken();
    const { rows } = await tx.query<{ expires_at: Date }>(
      `INSERT INTO invites (staff_id, email, role, token_hash, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(hours => $5)) RETURNING expires_at`,
      [staff.id, email, current?.role ?? role, hashToken(token), current ? PASSWORD_LINK_HOURS : INVITE_HOURS],
    );
    await recordAudit(tx, admin, 'invite_created', staff.name);
    return { inviteUrl: inviteUrl(token), expiresAt: rows[0].expires_at.toISOString() };
  });
}

export async function revokeInvite(admin: SessionUser, staffId: string): Promise<void> {
  await transaction(async (tx) => {
    const staff = await lockTeam(tx, admin, staffId);
    if (!(await revokePending(tx, staff.id))) throw new AppError('not_found');
    await recordAudit(tx, admin, 'invite_revoked', staff.name);
  });
}

/** Uses an invite once: creates the sign-in, or saves the new password of the one there is. */
async function takeInvite(tx: Db, tokenHash: string, passwordHash: string): Promise<string> {
  const found = await tx.query<{ staff_id: string }>('SELECT staff_id FROM invites WHERE token_hash = $1', [tokenHash]);
  if (!found.rows[0]) throw new AppError('not_found');
  const staff = await lockStaff(tx, found.rows[0].staff_id);
  const { rows } = await tx.query<{ email: string; role: Role }>(
    `UPDATE invites SET accepted_at = now()
     WHERE token_hash = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()
     RETURNING email, role`,
    [tokenHash],
  );
  const invite = rows.at(0);
  if (!invite || !staff.active) throw new AppError('not_found');
  const saved = await withFreeEmail(
    tx.query<{ id: string }>(
      `INSERT INTO users (name, email, role, staff_id, password_hash) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (staff_id) DO UPDATE SET email = excluded.email, password_hash = excluded.password_hash
       RETURNING id`,
      [staff.name, invite.email, invite.role, staff.id, passwordHash],
    ),
  );
  return saved.rows[0].id;
}

/** Sets a password with an invite or a password link, and ends every older session and open link. */
export async function acceptInvite(token: string, password: string): Promise<OpenedSession> {
  const passwordHash = await hashPassword(password);
  const tokenHash = hashToken(token);
  return transaction(async (tx) => {
    let userId = await takePasswordLink(tx, tokenHash);
    if (userId) await tx.query('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, passwordHash]);
    else userId = await takeInvite(tx, tokenHash, passwordHash);
    await tx.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
    await dropPasswordLinks(tx, userId);
    const session = await openSession(tx, userId);
    if (session.user.staffId) await revokePending(tx, session.user.staffId);
    await recordAudit(tx, session.user, 'password_set', session.user.name);
    return session;
  });
}
