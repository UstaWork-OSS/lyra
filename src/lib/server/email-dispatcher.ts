import { db } from '@/lib/db';
import type { BookingStatus, Lang, LocalizedText } from '@/lib/contract';
import { loadMailAccount } from './email-settings';
import { visitEmail } from './email-text';
import type { EmailKind } from './outbox';
import { forgetExpiredLimits } from './rate-limit';
import { failureReason, sendMail } from './smtp';
import { loadSettings } from './studio';
import { manageToken, manageUrl } from './tokens';
import { changeUntil } from './visit-rules';

const PAUSE_MS = 15_000;
const BATCH = 50;
/** Longer than sending can take, so nobody else picks a message up meanwhile. */
const LEASE_MINUTES = 5;
/** How long to wait after each failed try. After the last one it is given up. */
const RETRY_MINUTES = [1, 5, 30, 120];

/** Minutes until the next try, or null when there is none. */
export function retryAfter(attempts: number, reason: string): number | null {
  // The server says this address will never take mail.
  if (/^RCPT 5/.test(reason)) return null;
  return RETRY_MINUTES[attempts - 1] ?? null;
}

type VisitState = { status: BookingStatus; startsAt: Date; moved: boolean; email: string };

/** True when an email would tell the client something that no longer holds. */
export function isStale(kind: EmailKind, visit: VisitState, now: Date): boolean {
  if (!visit.email || visit.moved || visit.startsAt <= now) return true;
  if (kind === 'cancellation') return visit.status !== 'cancelled';
  if (kind === 'reminder') return visit.status !== 'confirmed';
  return visit.status === 'cancelled';
}

/** One reminder for each visit time. Whoever booked inside the reminder period needs none. */
async function queueReminders(): Promise<void> {
  await db().query(
    `INSERT INTO email_outbox (booking_id, kind, visit_starts_at)
     SELECT b.id, 'reminder', b.starts_at FROM bookings b CROSS JOIN email_settings e
     WHERE b.status = 'confirmed' AND b.starts_at > now()
       AND b.starts_at <= now() + make_interval(hours => e.reminder_hours)
       AND b.scheduled_at <= b.starts_at - make_interval(hours => e.reminder_hours)
     ON CONFLICT DO NOTHING`,
  );
}

type Claimed = { id: string; attempts: number; booking_id: string; kind: EmailKind; visit_starts_at: Date };

/** Takes the next message that is due. If this process dies, the message comes back after the lease. */
async function claimNext(): Promise<Claimed | null> {
  const { rows } = await db().query<Claimed>(
    `UPDATE email_outbox SET attempts = attempts + 1, next_attempt_at = now() + make_interval(mins => $1)
     WHERE id = (SELECT id FROM email_outbox WHERE status = 'pending' AND next_attempt_at <= now()
                 ORDER BY next_attempt_at, created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
     RETURNING id, attempts, booking_id, kind, visit_starts_at`,
    [LEASE_MINUTES],
  );
  return rows.at(0) ?? null;
}

async function settle(id: string, status: 'sent' | 'failed' | 'skipped', reason: string | null = null): Promise<void> {
  await db().query(
    `UPDATE email_outbox SET status = $2, last_error = $3, sent_at = CASE WHEN $2 = 'sent' THEN now() END WHERE id = $1`,
    [id, status, reason],
  );
}

type VisitRow = {
  code: string;
  status: BookingStatus;
  lang: Lang;
  service_name: LocalizedText;
  staff_name: string;
  starts_at: Date;
  price_kurus: number;
  contact_name: string;
  contact_email: string;
};

type Account = NonNullable<Awaited<ReturnType<typeof loadMailAccount>>>;

/** Sends one message about the visit as it is now. False when it is stale. */
async function deliver(account: Account, message: Claimed): Promise<boolean> {
  const { rows } = await db().query<VisitRow>(
    `SELECT b.code, b.status, b.lang, json_build_object('en', b.service_name_en, 'tr', b.service_name_tr) AS service_name,
            s.name AS staff_name, b.starts_at, b.price_kurus, b.contact_name, b.contact_email
     FROM bookings b JOIN staff s ON s.id = b.staff_id WHERE b.id = $1`,
    [message.booking_id],
  );
  const visit = rows.at(0);
  if (!visit) return false;
  const now = new Date();
  const moved = visit.starts_at.getTime() !== message.visit_starts_at.getTime();
  const state = { status: visit.status, startsAt: visit.starts_at, moved, email: visit.contact_email };
  if (isStale(message.kind, state, now)) return false;

  const { business, rules } = await loadSettings(db());
  const until = changeUntil(visit.starts_at, rules.changeCutoffHours);
  await sendMail(account, {
    id: message.id,
    fromName: business.name,
    fromAddress: account.fromAddress,
    to: visit.contact_email,
    ...visitEmail({
      kind: message.kind,
      lang: visit.lang,
      studio: business,
      clientName: visit.contact_name,
      serviceName: visit.service_name[visit.lang],
      staffName: visit.staff_name,
      startsAt: visit.starts_at,
      priceKurus: visit.price_kurus,
      code: visit.code,
      manageUrl: manageUrl(manageToken(visit.code)),
      changeUntil: until > now ? until : null,
    }),
  });
  return true;
}

/** Sends what is due. It stops at the first failure: the mail server may be away, and the next round is soon. */
export async function dispatchEmails(): Promise<void> {
  const account = await loadMailAccount();
  if (!account) return;
  await queueReminders();
  for (let sent = 0; sent < BATCH; sent += 1) {
    const message = await claimNext();
    if (!message) return;
    // Only a process that died while sending leaves a message with more tries than this.
    if (message.attempts > RETRY_MINUTES.length + 1) {
      await settle(message.id, 'failed', 'interrupted');
      continue;
    }
    let delivered: boolean;
    try {
      delivered = await deliver(account, message);
    } catch (error) {
      const reason = failureReason(error);
      console.error('email: not sent', message.kind, reason);
      const minutes = retryAfter(message.attempts, reason);
      if (minutes === null) await settle(message.id, 'failed', reason);
      else {
        await db().query(
          `UPDATE email_outbox SET last_error = $2, next_attempt_at = now() + make_interval(mins => $3) WHERE id = $1`,
          [message.id, reason, minutes],
        );
      }
      return;
    }
    await settle(message.id, delivered ? 'sent' : 'skipped');
  }
}

const holder = globalThis as unknown as { emailDispatcher?: boolean };

/** Keeps sending in the background for as long as the server runs. A round that fails is only logged. */
export function startEmailDispatcher(): void {
  if (holder.emailDispatcher) return;
  holder.emailDispatcher = true;
  const round = async (): Promise<void> => {
    try {
      await forgetExpiredLimits();
      await dispatchEmails();
    } catch (error) {
      console.error('email: round failed', failureReason(error));
    }
    schedule();
  };
  const schedule = (): void => {
    setTimeout(() => void round(), PAUSE_MS).unref();
  };
  schedule();
}
