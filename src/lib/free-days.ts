'use client';

import { useMemo } from 'react';
import { api } from '@/lib/api-client';
import type { AvailableDaysResponse, LocalDate } from '@/lib/contract';
import { addDays } from '@/lib/format';
import type { Loaded } from '@/lib/use-api';
import { useLoad } from '@/lib/use-load';

/** The most days one request may ask for. */
const MOST_DAYS = 62;

/** The days from one to another, both included, in parts that one request may ask for. */
export function dayRanges(from: LocalDate, to: LocalDate, most = MOST_DAYS): { from: LocalDate; to: LocalDate }[] {
  const ranges: { from: LocalDate; to: LocalDate }[] = [];
  for (let start = from; start <= to; start = addDays(start, most)) {
    const end = addDays(start, most - 1);
    ranges.push({ from: start, to: end < to ? end : to });
  }
  return ranges;
}

/** The days with a free time for a service, with one specialist or 'any'. */
export function useFreeDays(serviceId: string, staffId: string, from: LocalDate, to: LocalDate): Loaded<LocalDate[]> {
  const load = useMemo(
    () => async (signal: AbortSignal) => {
      const parts = await Promise.all(
        dayRanges(from, to).map((range) =>
          api<AvailableDaysResponse>(`/api/availability/days?${new URLSearchParams({ serviceId, staffId, ...range })}`, { signal }),
        ),
      );
      return parts.flatMap((part) => part.days);
    },
    [serviceId, staffId, from, to],
  );
  return useLoad(load);
}
