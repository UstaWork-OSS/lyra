import { db } from '@/lib/db';
import type { BookingStatus, LocalDate, ScheduleResponse, SessionUser, StaffBooking } from '@/lib/contract';
import { recheckAccess, staffScope } from './access';
import { recordAudit } from './audit';
import { AppError } from './errors';
import { queueEmail } from './outbox';
import { findStaffBookings } from './staff-bookings';
import { findTimeOff } from './staff-time';
import { dayBounds } from './time';
import { transaction } from './transaction';
import { allowedStatuses } from './visit-rules';

export async function getSchedule(
  user: SessionUser,
  requested: string | null,
  from: LocalDate,
  to: LocalDate,
): Promise<ScheduleResponse> {
  const staffId = staffScope(user, requested);
  const period = { staffId, from: dayBounds(from).start, to: dayBounds(to).end };
  const [bookings, timeOff] = await Promise.all([findStaffBookings(db(), period), findTimeOff(db(), period)]);
  // An admin can switch between everyone, also someone who left but had visits then.
  const { rows: specialists } = await db().query<{ id: string; name: string }>(
    `SELECT id, name FROM staff
     WHERE id = $1 OR ($1::uuid IS NULL AND (active OR id = ANY($2::uuid[])))
     ORDER BY created_at, name`,
    [staffScope(user, null), bookings.map((booking) => booking.staffId)],
  );
  return { bookings, timeOff, specialists };
}

export async function updateStatus(user: SessionUser, bookingId: string, status: BookingStatus): Promise<StaffBooking> {
  return transaction(async (tx) => {
    const staffId = staffScope(await recheckAccess(tx, user, 'anyone'), null);
    // Someone else's visit is answered like one that does not exist.
    const { rows } = await tx.query<{ code: string; status: BookingStatus; starts_at: Date }>(
      `SELECT code, status, starts_at FROM bookings
       WHERE id = $1 AND ($2::uuid IS NULL OR staff_id = $2) FOR UPDATE`,
      [bookingId, staffId],
    );
    const visit = rows.at(0);
    if (!visit) throw new AppError('not_found');
    const now = new Date();
    if (!allowedStatuses(visit.status, visit.starts_at, now).includes(status)) throw new AppError('invalid_transition');
    await tx.query('UPDATE bookings SET status = $2, updated_at = now() WHERE id = $1', [bookingId, status]);
    await recordAudit(tx, user, status === 'cancelled' ? 'booking_cancelled' : 'booking_status_changed', visit.code);
    if (status === 'cancelled' && visit.starts_at > now) await queueEmail(tx, bookingId, 'cancellation');
    const [booking] = await findStaffBookings(tx, { ids: [bookingId] });
    return booking;
  });
}
