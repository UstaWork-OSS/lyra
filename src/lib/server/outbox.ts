import type { Db } from './transaction';

export type EmailKind = 'confirmation' | 'change' | 'cancellation' | 'reminder';

/**
 * Queues an email about a visit as it is now. True when it was queued: with
 * no mail account set up there is nothing to send it with.
 */
export async function queueEmail(tx: Db, bookingId: string, kind: EmailKind): Promise<boolean> {
  const { rowCount } = await tx.query(
    `INSERT INTO email_outbox (booking_id, kind, visit_starts_at)
     SELECT id, $2, starts_at FROM bookings
     WHERE id = $1 AND EXISTS (SELECT 1 FROM email_settings)`,
    [bookingId, kind],
  );
  return rowCount === 1;
}
