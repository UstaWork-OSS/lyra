'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { visitTime } from '@/app/book/visit-time';
import { Calendar } from '@/components/Calendar';
import { Callout } from '@/components/Callout';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { SelectField } from '@/components/SelectField';
import { SlotPicker } from '@/components/SlotPicker';
import { useStudio } from '@/components/StudioProvider';
import { api, errorMessage, failureCode } from '@/lib/api-client';
import type { ClientBooking, Instant, LocalDate, ManageSlotsResponse, RescheduleRequest, StudioResponse } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { addDays, formatLocalDate, localDate } from '@/lib/format';
import { useFreeDays } from '@/lib/free-days';
import { useLoad } from '@/lib/use-load';
import { manageWords } from '../copy';
import { tokenHeader } from '../use-manage-token';

type Props = {
  booking: ClientBooking;
  token: string;
  onMove: (body: RescheduleRequest) => Promise<void>;
  onClose: () => void;
};

/** Choosing a new time for the visit, and a new specialist if wanted. */
export function MoveVisit(props: Props) {
  const { lang } = useLang();
  const studio = useStudio();
  const t = manageWords[lang];
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);

  return (
    <section className="card stack" aria-labelledby="manage-move-title">
      <h2 id="manage-move-title" ref={title} tabIndex={-1}>
        {t.moveTitle}
      </h2>
      <p className="muted">{fill(t.moveNow, { when: visitTime(props.booking.startsAt, lang), staff: props.booking.staffName })}</p>
      {studio.status === 'ready' ? (
        <MoveForm {...props} studio={studio.data} />
      ) : studio.status === 'error' ? (
        <ErrorState embedded body={errorMessage(studio.error, lang)} onRetry={studio.reload} />
      ) : (
        <LoadingState />
      )}
    </section>
  );
}

function MoveForm({ booking, token, studio, onMove, onClose }: Props & { studio: StudioResponse }) {
  const { lang } = useLang();
  const t = manageWords[lang];
  const offering = studio.specialists.filter((person) => person.serviceIds.includes(booking.serviceId));
  const [staffId, setStaffId] = useState(offering.some(({ id }) => id === booking.staffId) ? booking.staffId : 'any');
  const [date, setDate] = useState<LocalDate | null>(null);
  const [startsAt, setStartsAt] = useState<Instant | null>(null);
  const [refusal, setRefusal] = useState<unknown>(null);
  const [asking, setAsking] = useState(false);

  // Once the dialog has closed, bring the reason into view.
  const refusalBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (refusal && !asking) refusalBox.current?.focus();
  }, [refusal, asking]);

  const { today } = studio;
  const last = addDays(today, studio.rules.windowDays);
  const free = useFreeDays(booking.serviceId, staffId, today, last);
  // The visit's own day may look full only because of the visit itself.
  const own = localDate(booking.startsAt);
  const ownDay = own >= today && own <= last ? [own] : [];
  const day = date ?? ownDay[0] ?? free.data?.[0] ?? null;
  // When the free days cannot be loaded every day stays open: its times tell.
  const days = free.status === 'error' ? undefined : free.data ? [...new Set([...free.data, ...ownDay])].sort() : null;

  const loadSlots = useMemo(
    () =>
      day
        ? (signal: AbortSignal) =>
            api<ManageSlotsResponse>(`/api/bookings/manage/slots?${new URLSearchParams({ staffId, date: day })}`, {
              headers: tokenHeader(token),
              signal,
            })
        : null,
    [day, staffId, token],
  );
  const slots = useLoad(loadSlots);
  const chosen = slots.data?.slots.find((slot) => slot.startsAt === startsAt)?.startsAt ?? null;
  const same = chosen !== null && Date.parse(chosen) === Date.parse(booking.startsAt) && staffId === booking.staffId;

  async function move() {
    if (!chosen) return;
    try {
      await onMove({ staffId, startsAt: chosen });
    } catch (error) {
      if (!['slot_taken', 'slot_unavailable'].includes(failureCode(error))) throw error;
      setRefusal(error);
      setStartsAt(null);
      slots.reload();
      free.reload();
    }
  }

  function choose(next: { staffId?: string; date?: LocalDate; startsAt?: Instant }) {
    if (next.staffId) setStaffId(next.staffId);
    if (next.date) setDate(next.date);
    setStartsAt(next.startsAt ?? null);
    setRefusal(null);
  }

  return (
    <>
      {refusal ? (
        <div className="manage-notice" ref={refusalBox} tabIndex={-1}>
          <Callout tone="negative">{errorMessage(refusal, lang)}</Callout>
        </div>
      ) : null}
      <SelectField label={t.specialist} name="staff" value={staffId} onChange={(event) => choose({ staffId: event.target.value })}>
        <option value="any">{t.any}</option>
        {offering.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </SelectField>
      <Calendar label={t.calendar} value={day} onChange={(next) => choose({ date: next })} min={today} max={last} days={days} />
      {day ? (
        <>
          <h3>{formatLocalDate(day, lang)}</h3>
          <SlotPicker slots={slots} value={chosen} onChange={(instant) => choose({ startsAt: instant })} />
        </>
      ) : null}
      <p className="caption">{t.zoneNote}</p>
      {same ? (
        <p className="small muted" role="status">
          {t.sameTime}
        </p>
      ) : null}
      <div className="actions">
        <button type="button" className="btn btn-primary" disabled={!chosen || same} onClick={() => setAsking(true)}>
          {t.useTime}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          {t.keep}
        </button>
      </div>
      {asking && chosen ? (
        <ConfirmDialog title={t.moveConfirmTitle} confirmLabel={t.move} danger={false} onConfirm={move} onClose={() => setAsking(false)}>
          <p>{fill(t.moveConfirmBody, { from: visitTime(booking.startsAt, lang), to: visitTime(chosen, lang) })}</p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
