import { cookies } from 'next/headers';
import { db } from '@/lib/db';
import type { SessionUser } from '@/lib/contract';
import { appUrl } from '@/lib/env';
import { authorize } from './access';
import { hashToken, newSecretToken } from './tokens';
import type { Db } from './transaction';

const COOKIE = 'lyra_session';
const LIFETIME_SECONDS = 14 * 24 * 3600;

export type OpenedSession = { user: SessionUser; token: string };

/** Role and name are read each time, so a change or a deactivation counts at once. */
async function sessionUser(on: Db, token: string): Promise<SessionUser | null> {
  const { rows } = await on.query<SessionUser>(
    `SELECT u.id, COALESCE(s.name, u.name) AS name, u.email, u.role, u.staff_id AS "staffId"
     FROM sessions x JOIN users u ON u.id = x.user_id LEFT JOIN staff s ON s.id = u.staff_id
     WHERE x.token_hash = $1 AND x.expires_at > now() AND (s.id IS NULL OR s.active)`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

/** Who is signed in, or null. */
export async function getSession(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? sessionUser(db(), token) : null;
}

export const requireUser = async (): Promise<SessionUser> => authorize(await getSession(), 'anyone');
export const requireAdmin = async (): Promise<SessionUser> => authorize(await getSession(), 'admin');

/** Starts a session inside the caller's transaction. Give the token to setSessionCookie once it is committed. */
export async function openSession(tx: Db, userId: string): Promise<OpenedSession> {
  const token = newSecretToken();
  await tx.query('DELETE FROM sessions WHERE user_id = $1 AND expires_at <= now()', [userId]);
  await tx.query(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(secs => $3))',
    [hashToken(token), userId, LIFETIME_SECONDS],
  );
  const user = await sessionUser(tx, token);
  if (!user) throw new Error('session could not be opened');
  return { user, token };
}

export async function setSessionCookie(token: string): Promise<void> {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: appUrl().protocol === 'https:',
    path: '/',
    maxAge: LIFETIME_SECONDS,
  });
}

export async function closeSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db().query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  jar.delete(COOKIE);
}
