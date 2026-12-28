'use client';

import { useRef, useState } from 'react';

export type Outcome<T> = { ok: true; data: T } | { ok: false; error: unknown };

/**
 * Sends a change, one at a time. run() never throws: it gives the outcome, or
 * null when an earlier run is still on its way. error is the last failure.
 */
export function useAction<A extends unknown[], T>(action: (...args: A) => Promise<T>) {
  const running = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function run(...args: A): Promise<Outcome<T> | null> {
    if (running.current) return null;
    running.current = true;
    setPending(true);
    setError(null);
    try {
      return { ok: true, data: await action(...args) };
    } catch (failure) {
      setError(failure);
      return { ok: false, error: failure };
    } finally {
      running.current = false;
      setPending(false);
    }
  }

  return { run, pending, error, clearError: () => setError(null) };
}
