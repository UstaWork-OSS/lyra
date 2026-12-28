import { db } from '@/lib/db';
import type {
  BookingStatus,
  ClientBooking,
  CreateBookingRequest,
  CreateBookingResponse,
  LocalDate,
  ManageBookingResponse,
  SlotsResponse,
} from '@/lib/contract';
import { CLIENT_ACTOR, recordAudit } from './audit';
import { bookableStaff, chooseSpecialist, loadAvailability, slotsOn } from './availability';
import { AppError } from './errors';
import { queueEmail } from './outbox';
import { loadSettings } from './studio';
import { localDate, MINUTE } from './time';
import { manageToken, manageUrl, newBookingCode } from './tokens';
import { transaction, type Db } from './transaction';
import { canClientChange, changeUntil } from './visit-rules';

type VisitRow = {
  id: string;
  code: string;
  status: BookingStatus;
  service_id: string;
  service_name_en: string;
  service_name_tr: string;
  staff_id: string;
  staff_name: string;
  starts_at: Date;
  ends_at: Date;
  duration_minutes: number;
  price_kurus: number;
  contact_name: string;
};

async function visitByCode(on: Db, code: string, lock = false): Promise<VisitRow> {
  const { rows } = await on.query<VisitRow>(
    `SELECT b.id, b.code, b.status, b.service_id, b.service_name_en, b.service_name_tr, b.staff_id,
            s.name AS staff_name, b.starts_at, b.ends_at, b.duration_minutes, b.price_kurus, b.contact_name
     FROM bookings b JOIN staff s ON s.id = b.staff_id
     WHERE b.code = $1 ${lock ? 'FOR UPDATE OF b' : ''}`,
    [code],
  );
  if (!rows[0]) throw new AppError('not_found');
  return rows[0];
}

async function clientBooking(on: Db, code: string): Promise<ClientBooking> {
  const row = await visitByCode(on, code);
  const { changeCutoffHours } = (await loadSettings(on)).rules;
  return {
    code: row.code,
    status: row.status,
    serviceId: row.service_id,
    serviceName: { en: row.service_name_en, tr: row.service_name_tr },
    staffId: row.staff_id,
    staffName: row.staff_name,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at.toISOString(),
    durationMinutes: row.duration_minutes,
    priceKurus: row.price_kurus,
    clientName: row.contact_name,
    canChange: canClientChange(row.status, row.starts_at, changeCutoffHours, new Date()),
    changeUntil: changeUntil(row.starts_at, changeCutoffHours).toISOString(),
  };
}

type Contact = { name: string; email: string; phone: string };

/**
 * The client this email belongs to. Anyone can type any email, so one that is
 * known is left as it is and nothing about it is said.
 */
async function clientFor(tx: Db, contact: Contact): Promise<string> {
  // The second round is for a client erased between the two statements.
  for (let round = 0; round < 2; round += 1) {
    const added = await tx.query<{ id: string }>(
      `INSERT INTO clients (name, email, phone) VALUES ($1, $2, $3)
       ON CONFLICT (lower(email)) WHERE erased_at IS NULL DO NOTHING RETURNING id`,
      [contact.name, contact.email, contact.phone],
    );
    if (added.rows[0]) return added.rows[0].id;
    const known = await tx.query<{ id: string }>(
      'SELECT id FROM clients WHERE lower(email) = lower($1) AND erased_at IS NULL FOR KEY SHARE',
      [contact.email],
    );
    if (known.rows[0]) return known.rows[0].id;
  }
  throw new Error('client could not be saved');
}

export type NewBooking = Omit<CreateBookingRequest, 'startsAt' | 'note'> & { startsAt: Date; note: string | null };

export async function createBooking(input: NewBooking): Promise<CreateBookingResponse> {
  return transaction(async (tx) => {
    const services = await tx.query<{ name_en: string; name_tr: string; duration_minutes: number; price_kurus: number }>(
      'SELECT name_en, name_tr, duration_minutes, price_kurus FROM services WHERE id = $1 AND active',
      [input.serviceId],
    );
    const service = services.rows[0];
    if (!service) throw new AppError('not_found');

    const staffIds = await bookableStaff(tx, input.serviceId, input.staffId, true);
    const date = localDate(input.startsAt);
    const availability = await loadAvailability(tx, staffIds, service.duration_minutes, { from: date, to: date });
    const staffId = chooseSpecialist(availability, input.startsAt, new Date());
    const code = newBookingCode();
    const { rows } = await tx.query<{ id: string }>(
      `INSERT INTO bookings (code, client_id, service_id, staff_id, service_name_en, service_name_tr, duration_minutes,
         price_kurus, contact_name, contact_email, contact_phone, note, lang, starts_at, ends_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING id`,
      [
        code,
        await clientFor(tx, input),
        input.serviceId,
        staffId,
        service.name_en,
        service.name_tr,
        service.duration_minutes,
        service.price_kurus,
        input.name,
        input.email,
        input.phone,
        input.note,
        input.lang,
        input.startsAt,
        new Date(input.startsAt.getTime() + service.duration_minutes * MINUTE),
      ],
    );
    const emailQueued = await queueEmail(tx, rows[0].id, 'confirmation');
    const token = manageToken(code);
    return { booking: await clientBooking(tx, code), manageToken: token, manageUrl: manageUrl(token), emailQueued };
  });
}

/** The private link's token, for someone who knows both the code and the email. */
export async function findManageToken(code: string | null, email: string): Promise<string> {
  const { rowCount } = await db().query('SELECT 1 FROM bookings WHERE code = $1 AND lower(contact_email) = lower($2)', [
    code,
    email,
  ]);
  if (!code || !rowCount) throw new AppError('not_found');
  return manageToken(code);
}

export async function getManagedBooking(code: string): Promise<ManageBookingResponse> {
  return { booking: await clientBooking(db(), code) };
}

export async function managedSlots(code: string, staffId: string, date: LocalDate): Promise<SlotsResponse> {
  const visit = await visitByCode(db(), code);
  const staffIds = await bookableStaff(db(), visit.service_id, staffId);
  const period = { from: date, to: date, ignoreBookingId: visit.id };
  return slotsOn(await loadAvailability(db(), staffIds, visit.duration_minutes, period), date, new Date());
}

/** Locks the visit and refuses a change the client may no longer make. */
async function changeableVisit(tx: Db, code: string): Promise<VisitRow> {
  const visit = await visitByCode(tx, code, true);
  if (visit.status !== 'confirmed') throw new AppError('invalid_transition');
  const { changeCutoffHours } = (await loadSettings(tx)).rules;
  if (!canClientChange(visit.status, visit.starts_at, changeCutoffHours, new Date())) throw new AppError('cutoff_passed');
  return visit;
}

export async function rescheduleBooking(code: string, staffId: string, startsAt: Date): Promise<ManageBookingResponse> {
  return transaction(async (tx) => {
    // Staff first, then the visit: the same order wherever both are locked.
    const { service_id: serviceId } = await visitByCode(tx, code);
    const staffIds = await bookableStaff(tx, serviceId, staffId, true);
    const visit = await changeableVisit(tx, code);
    const date = localDate(startsAt);
    const period = { from: date, to: date, ignoreBookingId: visit.id };
    const availability = await loadAvailability(tx, staffIds, visit.duration_minutes, period);
    await tx.query(
      `UPDATE bookings SET staff_id = $2, starts_at = $3, ends_at = $4, scheduled_at = now(), updated_at = now()
       WHERE id = $1`,
      [
        visit.id,
        chooseSpecialist(availability, startsAt, new Date()),
        startsAt,
        new Date(startsAt.getTime() + visit.duration_minutes * MINUTE),
      ],
    );
    const emailQueued = await queueEmail(tx, visit.id, 'change');
    return { booking: await clientBooking(tx, code), emailQueued };
  });
}

export async function cancelBooking(code: string): Promise<ManageBookingResponse> {
  return transaction(async (tx) => {
    const visit = await changeableVisit(tx, code);
    await tx.query(`UPDATE bookings SET status = 'cancelled', updated_at = now() WHERE id = $1`, [visit.id]);
    await recordAudit(tx, CLIENT_ACTOR, 'booking_cancelled', code);
    const emailQueued = await queueEmail(tx, visit.id, 'cancellation');
    return { booking: await clientBooking(tx, code), emailQueued };
  });
}
