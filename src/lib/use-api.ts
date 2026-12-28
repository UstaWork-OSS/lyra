'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api-client';

export type Loaded<T> = (
  | { status: 'loading'; data?: undefined; error?: undefined }
  | { status: 'error'; data?: undefined; error: unknown }
  | { status: 'ready'; data: T; error?: undefined }
) & {
  /** Asks again. Data already shown stays until the answer comes. */
  reload: () => void;
};

type Settled<T> = { path: string; attempt: number } & ({ ok: true; data: T } | { ok: false; error: unknown });

/** Loads a GET path and again whenever it changes; null waits. */
export function useApi<T>(path: string | null): Loaded<T> {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);

  useEffect(() => {
    if (path === null) return;
    const controller = new AbortController();
    const settle = (result: Settled<T>) => {
      if (!controller.signal.aborted) setSettled(result);
    };
    api<T>(path, { signal: controller.signal }).then(
      (data) => settle({ path, attempt, ok: true, data }),
      (error: unknown) => settle({ path, attempt, ok: false, error }),
    );
    return () => controller.abort();
  }, [path, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  if (!settled || settled.path !== path) return { status: 'loading', reload };
  if (settled.ok) return { status: 'ready', data: settled.data, reload };
  // Asking again after a failure is loading, not the old failure.
  if (settled.attempt !== attempt) return { status: 'loading', reload };
  return { status: 'error', error: settled.error, reload };
}
