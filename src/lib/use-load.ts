'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Loaded } from '@/lib/use-api';

type Load<T> = (signal: AbortSignal) => Promise<T>;
type Settled<T> = { load: Load<T>; attempt: number } & ({ ok: true; data: T } | { ok: false; error: unknown });

/**
 * useApi for what one plain GET cannot ask: a request with a header, or several
 * at once. Memoize load: it runs again whenever it changes; null waits.
 */
export function useLoad<T>(load: Load<T> | null): Loaded<T> {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);

  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    const settle = (result: Settled<T>) => {
      if (!controller.signal.aborted) setSettled(result);
    };
    load(controller.signal).then(
      (data) => settle({ load, attempt, ok: true, data }),
      (error: unknown) => settle({ load, attempt, ok: false, error }),
    );
    return () => controller.abort();
  }, [load, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  if (!settled || settled.load !== load) return { status: 'loading', reload };
  if (settled.ok) return { status: 'ready', data: settled.data, reload };
  if (settled.attempt !== attempt) return { status: 'loading', reload };
  return { status: 'error', error: settled.error, reload };
}
