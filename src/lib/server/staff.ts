import { db } from '@/lib/db';
import type { AdminStaff, AdminStaffResponse, Role, SessionUser, StaffInput } from '@/lib/contract';
import { lockTeam, recheckAccess } from './access';
import { requireAnotherAdmin, revokePending, setRole } from './accounts';
import { recordAudit, type Actor } from './audit';
import { AppError } from './errors';
import type { Input } from './input';
import { dropPasswordLinks } from './password-reset';
import { transaction, type Db } from './transaction';

const MAX_SERVICES = 200;

/** The seven days of p's week, each with its shifts. */
const WEEK = `(
  SELECT json_agg(json_build_object('weekday', d.day, 'ranges', COALESCE((
    SELECT json_agg(json_build_object('start', to_char(w.start_time, 'HH24:MI'), 'end', to_char(w.end_time, 'HH24:MI'))
                    ORDER BY w.start_time)
    FROM work_hours w WHERE w.staff_id = p.id AND w.weekday = d.day), '[]'::json)) ORDER BY d.day)
  FROM generate_series(1, 7) AS d (day))`;

export function readStaff(input: Input): StaffInput {
  const staff = {
    name: input.text('name', { max: 80, min: 2 }),
    title: input.localized('title', { max: 80, min: 0 }),
    serviceIds: input.ids('serviceIds', MAX_SERVICES),
    active: input.boolean('active'),
  };
  input.check();
  return staff;
}

async function findStaff(on: Db, id: string | null): Promise<AdminStaff[]> {
  const { rows } = await on.query<AdminStaff>(
    `SELECT p.id, p.name, json_build_object('en', p.title_en, 'tr', p.title_tr) AS title, p.active,
            ARRAY(SELECT x.service_id::text FROM staff_services x WHERE x.staff_id = p.id ORDER BY 1) AS "serviceIds",
            ${WEEK} AS week,
            CASE WHEN u.id IS NOT NULL THEN json_build_object('email', u.email, 'role', u.role, 'status', 'active')
                 WHEN i.id IS NOT NULL THEN json_build_object('email', i.email, 'role', i.role, 'status', 'invited')
            END AS login
     FROM staff p LEFT JOIN users u ON u.staff_id = p.id
     LEFT JOIN invites i ON i.staff_id = p.id AND i.accepted_at IS NULL AND i.revoked_at IS NULL
     WHERE $1::uuid IS NULL OR p.id = $1
     ORDER BY p.created_at, p.name`,
    [id],
  );
  return rows;
}

export async function listStaff(): Promise<AdminStaffResponse> {
  const [staff, others] = await Promise.all([
    findStaff(db(), null),
    db().query<AdminStaffResponse['otherUsers'][number]>(
      'SELECT id, name, email, role FROM users WHERE staff_id IS NULL ORDER BY created_at',
    ),
  ]);
  return { staff, otherUsers: others.rows };
}

async function replaceServices(tx: Db, staffId: string, serviceIds: string[]): Promise<void> {
  await tx.query('DELETE FROM staff_services WHERE staff_id = $1', [staffId]);
  const { rowCount } = await tx.query(
    'INSERT INTO staff_services (staff_id, service_id) SELECT $1::uuid, id FROM services WHERE id = ANY($2::uuid[])',
    [staffId, serviceIds],
  );
  if (rowCount !== serviceIds.length) throw new AppError('invalid_input', { fields: { serviceIds: 'invalid' } });
}

export async function createStaff(admin: SessionUser, input: StaffInput): Promise<AdminStaff> {
  const { name, title, serviceIds, active } = input;
  return transaction(async (tx) => {
    await recheckAccess(tx, admin, 'admin');
    const { rows } = await tx.query<{ id: string }>(
      'INSERT INTO staff (name, title_en, title_tr, active) VALUES ($1, $2, $3, $4) RETURNING id',
      [name, title.en, title.tr, active],
    );
    await replaceServices(tx, rows[0].id, serviceIds);
    const [staff] = await findStaff(tx, rows[0].id);
    return staff;
  });
}

/** Someone who leaves can no longer sign in, and must not leave a client or the studio without anyone. */
async function deactivate(tx: Db, actor: Actor, staff: { id: string; name: string }): Promise<void> {
  const visits = await tx.query(
    `SELECT 1 FROM bookings WHERE staff_id = $1 AND status IN ('confirmed', 'checked_in') AND ends_at > now() LIMIT 1`,
    [staff.id],
  );
  if (visits.rowCount) throw new AppError('has_bookings');
  // Waits for a change this person is making right now.
  const users = await tx.query<{ id: string; role: Role }>(
    'SELECT id, role FROM users WHERE staff_id = $1 FOR NO KEY UPDATE',
    [staff.id],
  );
  const user = users.rows.at(0);
  if (user?.role === 'admin') await requireAnotherAdmin(tx, user.id);
  if (user) {
    await tx.query('DELETE FROM sessions WHERE user_id = $1', [user.id]);
    await dropPasswordLinks(tx, user.id);
  }
  await revokePending(tx, staff.id);
  await recordAudit(tx, actor, 'staff_deactivated', staff.name);
}

/** The staff lock keeps a booking from slipping in while someone is being deactivated. */
export async function updateStaff(admin: SessionUser, id: string, input: StaffInput): Promise<AdminStaff> {
  return transaction(async (tx) => {
    const before = await lockTeam(tx, admin, id);
    if (before.active && !input.active) await deactivate(tx, admin, before);
    await tx.query('UPDATE staff SET name = $2, title_en = $3, title_tr = $4, active = $5 WHERE id = $1', [
      id,
      input.name,
      input.title.en,
      input.title.tr,
      input.active,
    ]);
    await replaceServices(tx, id, input.serviceIds);
    const [staff] = await findStaff(tx, id);
    return staff;
  });
}

/** Changes the role of a sign-in, or of the invite that will become one. */
export async function updateRole(admin: SessionUser, id: string, role: Role): Promise<AdminStaff> {
  return transaction(async (tx) => {
    const locked = await lockTeam(tx, admin, id);
    if (!(await setRole(tx, admin, locked, role))) {
      const { rowCount } = await tx.query(
        'UPDATE invites SET role = $2 WHERE staff_id = $1 AND accepted_at IS NULL AND revoked_at IS NULL',
        [id, role],
      );
      if (!rowCount) throw new AppError('not_found');
      await recordAudit(tx, admin, 'role_changed', locked.name);
    }
    const [staff] = await findStaff(tx, id);
    return staff;
  });
}
