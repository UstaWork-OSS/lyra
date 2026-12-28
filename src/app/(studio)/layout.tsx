import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { StudioFrame } from './_components/StudioFrame';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function StudioLayout({ children }: { children: ReactNode }) {
  return <StudioFrame>{children}</StudioFrame>;
}
