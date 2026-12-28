import type { SessionUser } from '@/lib/contract';
import { AppError } from './errors';
import type { Db } from './transaction';

/** The signed-in person, refused when there is none or an admin is needed. */
export function authorize(user: SessionUser | null, needed: 'anyone' | 'admin'): SessionUser {
  if (!user) throw new AppError('unauthenticated');
  if (needed === 'admin' && user.role !== 'admin') throw new AppError('forbidden');
  return user;
}

/**
 * Reads the person again inside the transaction of their change: rights taken
 * away since the request began no longer count, and taking them away now waits
 * until the change is over. Locks are always taken in one order: who is an
 * administrator, then specialists, then this one.
 */
export async function recheckAccess(tx: Db, user: SessionUser, needed: 'anyone' | 'admin'): Promise<SessionUser> {
  // A statement of its own, so the next one sees what was saved while this one waited.
  await tx.query('SELECT 1 FROM users WHERE id = $1 FOR SHARE', [user.id]);
  const { rows } = await tx.query<SessionUser>(
    `SELECT u.id, COALESCE(s.name, u.name) AS name, u.email, u.role, u.staff_id AS "staffId"
     FROM users u LEFT JOIN staff s ON s.id = u.staff_id
     WHERE u.id = $1 AND (s.id IS NULL OR s.active)`,
    [user.id],
  );
  if (!rows[0]) throw new AppError('forbidden');
  return authorize(rows[0], needed);
}

/** One change at a time to who is an administrator. Released with the transaction. */
export async function lockAdmins(tx: Db): Promise<void> {
  await tx.query(`SELECT pg_advisory_xact_lock(hashtext('lyra:admins'))`);
}

export type StaffRow = { id: string; name: string; active: boolean };

/** Locks a specialist, so changes to their visits, hours and sign-in happen one after another. */
export async function lockStaff(tx: Db, staffId: string): Promise<StaffRow> {
  const { rows } = await tx.query<StaffRow>('SELECT id, name, active FROM staff WHERE id = $1 FOR NO KEY UPDATE', [
    staffId,
  ]);
  if (!rows[0]) throw new AppError('not_found');
  return rows[0];
}

/** How every change to a specialist or their sign-in starts: all locks in order, then a second look at the admin. */
export async function lockTeam(tx: Db, admin: SessionUser, staffId: string): Promise<StaffRow> {
  await lockAdmins(tx);
  const staff = await lockStaff(tx, staffId);
  await recheckAccess(tx, admin, 'admin');
  return staff;
}

/**
 * How every change to a specialist's hours starts: the locks, then a second
 * look at whether the person may still change them. Others are the colleagues
 * who are given a visit by it.
 */
export async function lockHours(tx: Db, user: SessionUser, staffId: string, others: string[] = []): Promise<StaffRow> {
  // In id order, as a booking takes them, so two never wait on each other.
  await tx.query('SELECT 1 FROM staff WHERE id = ANY($1::uuid[]) ORDER BY id FOR NO KEY UPDATE', [[staffId, ...others]]);
  const staff = await lockStaff(tx, staffId);
  staffScope(await recheckAccess(tx, user, 'anyone'), staff.id);
  return staff;
}

/**
 * Whose records a person reaches. Staff get their own and are refused anyone
 * else's. An admin gets the one asked for, or null when none was named.
 */
export function staffScope(user: SessionUser, requested: string | null): string | null {
  if (user.role === 'admin') return requested;
  if (!user.staffId || (requested && requested.toLowerCase() !== user.staffId)) throw new AppError('forbidden');
  return user.staffId;
}

/** The one specialist a request is about: the one named, or the person's own record. */
export function staffTarget(user: SessionUser, requested: string | null): string {
  const staffId = staffScope(user, requested) ?? user.staffId;
  if (!staffId) throw new AppError('invalid_input', { fields: { staffId: 'required' } });
  return staffId;
}
