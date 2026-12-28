'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { SelectField } from '@/components/SelectField';
import { useStudio } from '@/components/StudioProvider';
import { useToast } from '@/components/ToastProvider';
import { errorMessage } from '@/lib/api-client';
import type { LocalDate, ScheduleResponse, StaffBooking } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { addDays, formatLocalDate, studioToday, weekdayOf } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import { scheduleWords } from '../copy';
import { dayEntries, periodOf, type View } from '../schedule-view';
import styles from '../schedule.module.css';
import { useSignedOut } from '../use-signed-out';
import { DayEntries } from './DayEntries';
import { VisitDetails } from './VisitDetails';

/** The visits of a day or a week, one's own or, for an administrator, anyone's. */
export function ScheduleScreen({ today }: { today: LocalDate }) {
  const { lang, words } = useLang();
  const showToast = useToast();
  const studio = useStudio();
  const [view, setView] = useState<View>('day');
  const [date, setDate] = useState(today);
  const [staffId, setStaffId] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [specialists, setSpecialists] = useState<ScheduleResponse['specialists']>([]);
  const t = scheduleWords[lang];

  const { from, to } = periodOf(view, date);
  const schedule = useApi<ScheduleResponse>(
    `/api/staff/schedule?${new URLSearchParams({ from, to, ...(staffId ? { staffId } : {}) })}`,
  );
  const { data, reload } = schedule;
  useSignedOut(schedule.error);

  // The names stay in the filter while another period is loading.
  if (data && !staffId && data.specialists !== specialists) setSpecialists(data.specialists);

  useEffect(() => {
    // A page left open in the background may have missed new bookings.
    const refresh = () => {
      if (document.visibilityState === 'visible') reload();
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [reload]);

  const step = view === 'day' ? 1 : 7;
  const short: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
  const range =
    view === 'day'
      ? formatLocalDate(date, lang, { ...short, weekday: 'short', year: 'numeric' })
      : `${formatLocalDate(from, lang, short)} – ${formatLocalDate(to, lang, { ...short, year: 'numeric' })}`;
  const open = data?.bookings.find(({ id }) => id === openId);

  function onChanged(visit: StaffBooking) {
    setOpenId(null);
    showToast(fill(t.changed, { client: visit.clientName, status: words.status[visit.status] }));
    reload();
  }

  function isShown(day: LocalDate, shown: ScheduleResponse): boolean {
    const hours = studio.data?.hours.find(({ weekday }) => weekday === weekdayOf(day));
    return !hours || !hours.closed || dayEntries(shown, day).visits.length > 0;
  }

  function body() {
    if (schedule.status === 'error') {
      return <ErrorState embedded title={t.failed} body={errorMessage(schedule.error, lang)} onRetry={reload} />;
    }
    if (!data) return <LoadingState />;
    if (view === 'day') {
      const { visits, timeOff } = dayEntries(data, date);
      return (
        <div className="stack">
          {timeOff.length + visits.length > 0 ? <DayEntries schedule={data} day={date} onOpen={setOpenId} /> : null}
          {visits.length === 0 ? <EmptyState title={t.emptyDay} body={t.emptyDayBody} /> : null}
        </div>
      );
    }
    const days = [0, 1, 2, 3, 4, 5, 6].map((offset) => addDays(from, offset)).filter((day) => isShown(day, data));
    return (
      <div className={styles.week} style={{ '--days': days.length } as CSSProperties}>
        {days.map((day) => {
          const isToday = day === studioToday();
          return (
            <section key={day} className={`${styles.wday} ${isToday ? styles.today : ''}`} aria-labelledby={`day-${day}`}>
              <h3 id={`day-${day}`} aria-current={isToday ? 'date' : undefined}>
                {formatLocalDate(day, lang, { ...short, weekday: 'short' })}
              </h3>
              <DayEntries schedule={data} day={day} onOpen={setOpenId} />
              {dayEntries(data, day).visits.length === 0 ? <p className="caption">{t.noVisits}</p> : null}
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <div className="stack stack-6">
      <header className="page-head">
        <div className="stack stack-2">
          <p className="eyebrow">{t.studio}</p>
          <h1>{t.title}</h1>
          <p className="muted">{view === 'day' ? t.leadDay : t.leadWeek}</p>
        </div>
        <div className="segmented" role="group" aria-label={t.view}>
          <button type="button" aria-pressed={view === 'day'} onClick={() => setView('day')}>
            {t.day}
          </button>
          <button type="button" aria-pressed={view === 'week'} onClick={() => setView('week')}>
            {t.week}
          </button>
        </div>
      </header>
      <div className="card">
        <div className={styles.bar}>
          <div className="cluster">
            <button
              type="button"
              className="btn btn-icon"
              aria-label={view === 'day' ? t.previousDay : t.previousWeek}
              onClick={() => setDate(addDays(date, -step))}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setDate(studioToday())}>
              {t.today}
            </button>
            <button
              type="button"
              className="btn btn-icon"
              aria-label={view === 'day' ? t.nextDay : t.nextWeek}
              onClick={() => setDate(addDays(date, step))}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
            <h2 className={styles.range} aria-live="polite">
              {range}
            </h2>
          </div>
          {specialists.length > 1 ? (
            <div className={styles.filter}>
              <SelectField label={t.specialist} name="staff" value={staffId} onChange={(event) => setStaffId(event.target.value)}>
                <option value="">{t.everyone}</option>
                {specialists.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </SelectField>
            </div>
          ) : null}
        </div>
        <div className={styles.body} aria-busy={schedule.status === 'loading'}>
          {body()}
        </div>
      </div>
      {open ? <VisitDetails key={open.id} visit={open} onClose={() => setOpenId(null)} onChanged={onChanged} onStale={reload} /> : null}
    </div>
  );
}
