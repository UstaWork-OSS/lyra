'use client';

import type { ReactNode } from 'react';
import { useLang } from '@/components/LangProvider';
import { StatusBadge } from '@/components/StatusBadge';
import type { ClientBooking } from '@/lib/contract';
import { manageWords } from '../copy';

/** The page's heading, with the code and status once the booking is known. */
export function ManageFrame({ booking, children }: { booking?: ClientBooking; children: ReactNode }) {
  const { lang } = useLang();
  const t = manageWords[lang];
  return (
    <div className="manage-view stack">
      <header className="page-head">
        <div className="stack stack-2">
          <p className="eyebrow">{t.eyebrow}</p>
          <h1>{t.title}</h1>
          {booking ? (
            <p className="muted">
              {t.code}: <strong className="mono">{booking.code}</strong>
            </p>
          ) : null}
        </div>
        {booking ? <StatusBadge status={booking.status} /> : null}
      </header>
      {children}
    </div>
  );
}
