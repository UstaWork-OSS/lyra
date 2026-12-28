import { db } from '@/lib/db';
import type {
  ClientDetailResponse,
  ClientsResponse,
  ClientSummary,
  SessionUser,
  UpdateClientRequest,
} from '@/lib/contract';
import { recheckAccess } from './access';
import { withFreeEmail } from './accounts';
import { recordAudit } from './audit';
import { AppError } from './errors';
import { findStaffBookings } from './staff-bookings';
import { transaction, type Db } from './transaction';

const PAGE_SIZE = 25;

/** Stands where an erased person's name was. */
const ERASED_NAME = '—';

type Search = { id?: string; text?: string | null };

/** The digits to look for in phone numbers. A leading 0 is dropped, so 0532 also finds +90 532. */
export function phoneDigits(text: string): string | null {
  if (!/^[+0-9 ()-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, '').replace(/^0+/, '');
  return digits.length >= 3 ? digits : null;
}

const MATCHES = `erased_at IS NULL AND ($1::uuid IS NULL OR id = $1)
  AND ($2::text IS NULL OR strpos(lower(name), lower($2)) > 0 OR strpos(lower(email), lower($2)) > 0
    OR strpos(regexp_replace(phone, '[^0-9]', '', 'g'), $3::text) > 0)`;

const matchValues = ({ id, text }: Search): unknown[] => [id ?? null, text ?? null, text ? phoneDigits(text) : null];

type Row = Omit<ClientSummary, 'lastVisitAt' | 'nextVisitAt'> & { lastVisitAt: Date | null; nextVisitAt: Date | null };

async function findClients(on: Db, search: Search, page = 1): Promise<ClientSummary[]> {
  const { rows } = await on.query<Row>(
    `SELECT c.id, c.name, c.email, c.phone, v.*
     FROM (SELECT id, name, email, phone FROM clients WHERE ${MATCHES}
           ORDER BY lower(name), id LIMIT $4 OFFSET $5) c
     CROSS JOIN LATERAL (
       SELECT count(*) FILTER (WHERE status <> 'cancelled')::integer AS "visitCount",
              max(starts_at) FILTER (WHERE status NOT IN ('cancelled', 'no_show') AND starts_at <= now()) AS "lastVisitAt",
              min(starts_at) FILTER (WHERE status IN ('confirmed', 'checked_in') AND starts_at > now()) AS "nextVisitAt"
       FROM bookings WHERE client_id = c.id
     ) v
     ORDER BY lower(c.name), c.id`,
    [...matchValues(search), PAGE_SIZE, (page - 1) * PAGE_SIZE],
  );
  return rows.map((row) => ({
    ...row,
    lastVisitAt: row.lastVisitAt?.toISOString() ?? null,
    nextVisitAt: row.nextVisitAt?.toISOString() ?? null,
  }));
}

export async function listClients(text: string | null, page: number): Promise<ClientsResponse> {
  const [clients, count] = await Promise.all([
    findClients(db(), { text }, page),
    db().query<{ total: number }>(
      `SELECT count(*)::integer AS total FROM clients WHERE ${MATCHES}`,
      matchValues({ text }),
    ),
  ]);
  return { clients, total: count.rows[0].total, page, pageSize: PAGE_SIZE };
}

export async function getClient(id: string, on: Db = db()): Promise<ClientDetailResponse> {
  const [client] = await findClients(on, { id });
  if (!client) throw new AppError('not_found');
  return { client, bookings: await findStaffBookings(on, { clientId: id }) };
}

/** Visits already booked keep the contact details they were booked with. */
export async function updateClient(
  admin: SessionUser,
  id: string,
  { name, email, phone }: UpdateClientRequest,
): Promise<ClientDetailResponse> {
  return transaction(async (tx) => {
    await recheckAccess(tx, admin, 'admin');
    await withFreeEmail(
      tx.query('UPDATE clients SET name = $2, email = $3, phone = $4 WHERE id = $1 AND erased_at IS NULL', [
        id,
        name,
        email,
        phone,
      ]),
    );
    return getClient(id, tx);
  });
}

/** Removes who the person was, everywhere it is kept. Their visits stay, so past revenue still adds up. */
export async function eraseClient(admin: SessionUser, id: string): Promise<void> {
  await transaction(async (tx) => {
    await recheckAccess(tx, admin, 'admin');
    // The lock makes a booking that names this client wait until the erasure is over.
    const known = await tx.query('SELECT 1 FROM clients WHERE id = $1 AND erased_at IS NULL FOR UPDATE', [id]);
    if (!known.rowCount) throw new AppError('not_found');
    const upcoming = await tx.query(
      `SELECT 1 FROM bookings WHERE client_id = $1 AND status IN ('confirmed', 'checked_in') AND ends_at > now() LIMIT 1`,
      [id],
    );
    if (upcoming.rowCount) throw new AppError('has_bookings');
    await tx.query(`UPDATE clients SET name = $2, email = '', phone = '', erased_at = now() WHERE id = $1`, [
      id,
      ERASED_NAME,
    ]);
    await tx.query(
      `UPDATE bookings SET contact_name = $2, contact_email = '', contact_phone = '', note = NULL, updated_at = now()
       WHERE client_id = $1`,
      [id, ERASED_NAME],
    );
    await tx.query(
      `UPDATE email_outbox SET status = 'skipped'
       WHERE status = 'pending' AND booking_id IN (SELECT id FROM bookings WHERE client_id = $1)`,
      [id],
    );
    // The id, not the name: the log must not remember who was erased.
    await recordAudit(tx, admin, 'client_erased', id.toLowerCase());
  });
}
