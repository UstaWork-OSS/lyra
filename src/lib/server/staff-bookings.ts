import type { StaffBooking } from '@/lib/contract';
import type { Db } from './transaction';
import { allowedStatuses } from './visit-rules';

/** What is left out does not narrow the search. From and to are about when a visit starts; to is not included. */
type Filter = { ids?: string[]; staffId?: string | null; clientId?: string; from?: Date; to?: Date };

/** Enough for any one person's history, and a bound on what a single request reads. */
const MAX_HISTORY = 500;

type Row = Omit<StaffBooking, 'startsAt' | 'endsAt' | 'allowedStatuses'> & { startsAt: Date; endsAt: Date };

/**
 * Visits as the studio sees them, in order of time; one client's history comes
 * newest first. The caller decides whose may be asked for.
 */
export async function findStaffBookings(on: Db, filter: Filter): Promise<StaffBooking[]> {
  const { rows } = await on.query<Row>(
    `SELECT b.id, b.code, b.status, json_build_object('en', b.service_name_en, 'tr', b.service_name_tr) AS "serviceName",
            b.staff_id AS "staffId", s.name AS "staffName", b.client_id AS "clientId", b.contact_name AS "clientName",
            b.contact_phone AS "clientPhone", b.contact_email AS "clientEmail", b.note,
            b.starts_at AS "startsAt", b.ends_at AS "endsAt", b.price_kurus AS "priceKurus"
     FROM bookings b JOIN staff s ON s.id = b.staff_id
     WHERE ($1::uuid[] IS NULL OR b.id = ANY($1)) AND ($2::uuid IS NULL OR b.staff_id = $2)
       AND ($3::uuid IS NULL OR b.client_id = $3)
       AND ($4::timestamptz IS NULL OR b.starts_at >= $4) AND ($5::timestamptz IS NULL OR b.starts_at < $5)
     ORDER BY b.starts_at ${filter.clientId ? 'DESC' : 'ASC'}, s.name, b.id LIMIT $6`,
    [
      filter.ids ?? null,
      filter.staffId ?? null,
      filter.clientId ?? null,
      filter.from ?? null,
      filter.to ?? null,
      filter.clientId ? MAX_HISTORY : null,
    ],
  );
  const now = new Date();
  return rows.map((row) => ({
    ...row,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    allowedStatuses: allowedStatuses(row.status, row.startsAt, now),
  }));
}
