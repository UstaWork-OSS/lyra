'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { StudioResponse } from '@/lib/contract';
import { useApi, type Loaded } from '@/lib/use-api';

const StudioContext = createContext<Loaded<StudioResponse>>({ status: 'loading', reload: () => {} });

/** The studio's public details, loaded once for the whole application. Call reload() after changing them. */
export function useStudio(): Loaded<StudioResponse> {
  return useContext(StudioContext);
}

export function StudioProvider({ children }: { children: ReactNode }) {
  const studio = useApi<StudioResponse>('/api/studio');
  return <StudioContext.Provider value={studio}>{children}</StudioContext.Provider>;
}
