import { db } from '@/lib/db';
import type { AuditAction, AuditEntry, AuditResponse } from '@/lib/contract';
import type { Db } from './transaction';

const PAGE_SIZE = 50;

export type Actor = { id: string | null; name: string };

/** A client acting through their private link. */
export const CLIENT_ACTOR: Actor = { id: null, name: 'client' };

/** Call it inside the transaction of the change, so neither exists without the other. */
export async function recordAudit(tx: Db, actor: Actor, action: AuditAction, subject: string): Promise<void> {
  await tx.query('INSERT INTO audit_log (actor_user_id, actor_name, action, subject) VALUES ($1, $2, $3, $4)', [
    actor.id,
    actor.name,
    action,
    subject,
  ]);
}

export async function listAudit(page: number): Promise<AuditResponse> {
  const [entries, total] = await Promise.all([
    db().query<Omit<AuditEntry, 'at'> & { at: Date }>(
      `SELECT id, at, actor_name AS "actorName", action, subject FROM audit_log
       ORDER BY at DESC, id LIMIT $1 OFFSET $2`,
      [PAGE_SIZE, (page - 1) * PAGE_SIZE],
    ),
    db().query<{ total: number }>('SELECT count(*)::integer AS total FROM audit_log'),
  ]);
  return {
    entries: entries.rows.map((entry) => ({ ...entry, at: entry.at.toISOString() })),
    total: total.rows[0].total,
    page,
    pageSize: PAGE_SIZE,
  };
}
