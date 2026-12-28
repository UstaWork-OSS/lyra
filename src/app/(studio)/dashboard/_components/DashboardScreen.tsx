'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ErrorState } from '@/components/ErrorState';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { useStudio } from '@/components/StudioProvider';
import { errorMessage } from '@/lib/api-client';
import type { DashboardResponse, LocalDate } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { addDays, formatLocalDate } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import { dashboardWords } from '../copy';
import styles from '../dashboard.module.css';
import { DayOverview } from './DayOverview';

/** The studio's figures for one day. Today comes from the server, in the studio's zone. */
export function DashboardScreen({ today }: { today: LocalDate }) {
  const { lang, words } = useLang();
  const t = dashboardWords[lang];
  const studio = useStudio();
  const [date, setDate] = useState(today);
  const dashboard = useApi<DashboardResponse>(`/api/admin/dashboard?${new URLSearchParams({ date })}`);
  const name = studio.data?.business.name ?? words.product.name;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>{fill(date === today ? t.todayAt : t.dayAt, { studio: name })}</h1>
          <p className="muted" aria-live="polite">
            {formatLocalDate(date, lang)}
          </p>
        </div>
        <div className="cluster">
          <Link className="btn" href="/schedule">
            {t.openSchedule}
          </Link>
          <Link className="btn btn-primary" href="/admin">
            {t.manageServices}
          </Link>
        </div>
      </div>
      <div className="toolbar" role="group" aria-label={t.dayTools}>
        <button type="button" className="btn btn-icon" aria-label={t.previousDay} onClick={() => setDate(addDays(date, -1))}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="m10 4-4 4 4 4" />
          </svg>
        </button>
        <input
          type="date"
          className={`input ${styles.dateInput}`}
          aria-label={t.day}
          value={date}
          onChange={(event) => {
            if (event.target.validity.valid && event.target.value) setDate(event.target.value);
          }}
        />
        <button type="button" className="btn btn-icon" aria-label={t.nextDay} onClick={() => setDate(addDays(date, 1))}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="m6 4 4 4-4 4" />
          </svg>
        </button>
        <button type="button" className="btn" disabled={date === today} onClick={() => setDate(today)}>
          {t.today}
        </button>
      </div>
      {dashboard.status === 'loading' ? <LoadingState /> : null}
      {dashboard.status === 'error' ? (
        <ErrorState embedded title={t.failed} body={errorMessage(dashboard.error, lang)} onRetry={dashboard.reload} />
      ) : null}
      {dashboard.status === 'ready' ? <DayOverview data={dashboard.data} isToday={dashboard.data.date === today} /> : null}
    </div>
  );
}
