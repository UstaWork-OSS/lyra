'use client';

import { useMemo } from 'react';
import { api } from '@/lib/api-client';
import type { AdminStaff, StaffAvailabilityResponse, WorkDay } from '@/lib/contract';
import type { Loaded } from '@/lib/use-api';
import { useLoad } from '@/lib/use-load';

/** The working week of each specialist, by their id. Waits until the team is known. */
export function useWeeks(staff: AdminStaff[] | undefined): Loaded<Record<string, WorkDay[]>> {
  // As text, so loading the same team again does not load every week again.
  const ids = staff ? JSON.stringify(staff.map(({ id }) => id)) : null;
  const load = useMemo(() => {
    if (ids === null) return null;
    return async (signal: AbortSignal) => {
      const weeks = (JSON.parse(ids) as string[]).map(async (staffId): Promise<[string, WorkDay[]]> => {
        const query = new URLSearchParams({ staffId });
        const { week } = await api<StaffAvailabilityResponse>(`/api/staff/availability?${query}`, { signal });
        return [staffId, week];
      });
      return Object.fromEntries(await Promise.all(weeks));
    };
  }, [ids]);
  return useLoad(load);
}
