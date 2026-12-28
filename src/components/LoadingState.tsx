'use client';

import { useLang } from '@/components/LangProvider';

/** What a screen, or a part of one, shows while its data is on the way. */
export function LoadingState() {
  const { words } = useLang();
  return (
    <div className="stack">
      <p className="muted" role="status">
        {words.loading}
      </p>
      <div className="skeleton skeleton-line" aria-hidden="true" />
      <div className="skeleton skeleton-card" aria-hidden="true" />
    </div>
  );
}
