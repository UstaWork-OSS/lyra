import { createHmac } from 'node:crypto';
import { db } from '@/lib/db';
import { appKey } from '@/lib/secret';
import { AppError } from './errors';
import { clientAddress } from './http';

// Callers whose address is unknown share one bucket, so it holds a few more.
const SHARED_FACTOR = 5;

type Limit = { max: number; seconds: number };

/** Addresses are personal, so the table holds only a keyed hash of them. */
const hashKey = (key: string): string => createHmac('sha256', appKey('rate-limit')).update(key).digest('hex');

const emailKey = (email: string, action: string): string => `${action}:email:${email.toLowerCase()}`;

/** Counts one attempt and refuses it once there were too many. */
async function count(key: string, { max, seconds }: Limit): Promise<void> {
  const { rows } = await db().query<{ count: number }>(
    `INSERT INTO rate_limits AS r (key, count, resets_at)
     VALUES ($1, 1, now() + make_interval(secs => $2))
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN r.resets_at <= now() THEN 1 ELSE r.count + 1 END,
       resets_at = CASE WHEN r.resets_at <= now() THEN excluded.resets_at ELSE r.resets_at END
     RETURNING count`,
    [hashKey(key), seconds],
  );
  if (rows[0].count > max) throw new AppError('rate_limited');
}

export async function limitAddress(request: Request, action: string, limit: Limit): Promise<void> {
  const address = clientAddress(request.headers);
  const max = address === 'shared' ? limit.max * SHARED_FACTOR : limit.max;
  await count(`${action}:address:${address}`, { ...limit, max });
}

export async function limitEmail(email: string, action: string, limit: Limit): Promise<void> {
  await count(emailKey(email, action), limit);
}

/** Drops counts whose time is over, so the table does not grow for ever. */
export async function forgetExpiredLimits(): Promise<void> {
  await db().query('DELETE FROM rate_limits WHERE resets_at <= now()');
}

/** Forgets the attempts for an email once its owner got through. */
export async function clearEmailLimit(email: string, action: string): Promise<void> {
  await db().query('DELETE FROM rate_limits WHERE key = $1', [hashKey(emailKey(email, action))]);
}
