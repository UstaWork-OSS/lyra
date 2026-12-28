import type { QueryResult, QueryResultRow } from 'pg';
import { db } from '@/lib/db';
import { AppError, pgCode } from './errors';

/** What a query runs on: the pool, or the one connection of a transaction. */
export interface Db {
  query<R extends QueryResultRow>(text: string, values?: unknown[]): Promise<QueryResult<R>>;
}

const EXCLUSION_VIOLATION = '23P01';

/**
 * Runs work in one transaction. The database's own refusal of two visits that
 * overlap is the last word on a lost race, and reads as slot_taken.
 */
export async function transaction<T>(work: (tx: Db) => Promise<T>): Promise<T> {
  const client = await db().connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {
      broken = true;
    });
    throw pgCode(error) === EXCLUSION_VIOLATION ? new AppError('slot_taken') : error;
  } finally {
    client.release(broken);
  }
}
