'use client';

import { Calendar } from '@/components/Calendar';
import { Callout } from '@/components/Callout';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { useLang } from '@/components/LangProvider';
import { SlotPicker } from '@/components/SlotPicker';
import { errorMessage } from '@/lib/api-client';
import type { Instant, LocalDate, SlotsResponse } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { addDays, formatLocalDate } from '@/lib/format';
import { useFreeDays } from '@/lib/free-days';
import { useApi } from '@/lib/use-api';
import { bookWords } from '../copy';
import { StepNav } from './StepNav';

type Props = {
  serviceId: string;
  staffId: string;
  today: LocalDate;
  windowDays: number;
  date: LocalDate | null;
  startsAt: Instant | null;
  /** Why the server refused the time chosen before. */
  refusal: unknown;
  onChange: (date: LocalDate, startsAt: Instant | null) => void;
  onBack: () => void;
  onNext: () => void;
};

export function TimeStep({ serviceId, staffId, today, windowDays, date, startsAt, refusal, onChange, onBack, onNext }: Props) {
  const { lang } = useLang();
  const t = bookWords[lang];
  const last = addDays(today, windowDays);
  const free = useFreeDays(serviceId, staffId, today, last);
  const day = date && free.data?.includes(date) ? date : (free.data?.[0] ?? null);
  const slots = useApi<SlotsResponse>(day ? `/api/availability?${new URLSearchParams({ serviceId, staffId, date: day })}` : null);
  const stillFree = slots.data?.slots.some((slot) => slot.startsAt === startsAt) ?? false;
  const settled = slots.status === 'ready' || (free.status === 'ready' && !day);
  const gone = startsAt !== null && settled && !stillFree;

  function picker() {
    if (free.status === 'error') {
      return <ErrorState embedded title={t.daysFailed} body={errorMessage(free.error, lang)} onRetry={free.reload} />;
    }
    if (free.status === 'ready' && !day) {
      return (
        <EmptyState
          title={t.noDays}
          body={fill(t.noDaysBody, { days: windowDays })}
          action={
            <button type="button" className="btn" onClick={onBack}>
              {t.otherSpecialist}
            </button>
          }
        />
      );
    }
    return (
      <>
        <Calendar label={t.calendar} value={day} onChange={(next) => onChange(next, null)} min={today} max={last} days={free.data ?? null} />
        {day ? <h3>{formatLocalDate(day, lang)}</h3> : null}
        <SlotPicker slots={slots} value={startsAt} onChange={(instant) => day && onChange(day, instant)} />
        <p className="caption">{t.zoneNote}</p>
      </>
    );
  }

  return (
    <div className="stack">
      <h2 tabIndex={-1}>{t.timeTitle}</h2>
      {refusal ? (
        <Callout tone="negative">
          {errorMessage(refusal, lang)} {t.detailsKept}
        </Callout>
      ) : gone ? (
        <Callout tone="negative">{t.timeGone}</Callout>
      ) : null}
      {picker()}
      <StepNav onBack={onBack} ready={stillFree} onNext={onNext} />
    </div>
  );
}
