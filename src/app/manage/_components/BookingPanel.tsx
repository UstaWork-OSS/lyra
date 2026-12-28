'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { visitTime } from '@/app/book/visit-time';
import { Callout } from '@/components/Callout';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { api, errorMessage, failureCode } from '@/lib/api-client';
import type { ClientBooking, ManageBookingResponse, RescheduleRequest } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { formatMoney, localTime } from '@/lib/format';
import { useLoad } from '@/lib/use-load';
import { manageWords } from '../copy';
import { tokenHeader } from '../use-manage-token';
import { LookupForm } from './LookupForm';
import { ManageFrame } from './ManageFrame';
import { MoveVisit } from './MoveVisit';
import { StudioContact } from './StudioContact';

type Notice = { kind: 'moved' | 'cancelled'; emailQueued: boolean } | { kind: 'refused'; error: unknown };

/** The booking a token opens, with moving and cancelling it. */
export function BookingPanel({ token }: { token: string }) {
  const { lang, words } = useLang();
  const t = manageWords[lang];
  const load = useMemo(
    () => (signal: AbortSignal) => api<ManageBookingResponse>('/api/bookings/manage', { headers: tokenHeader(token), signal }),
    [token],
  );
  const loaded = useLoad(load);
  const [changed, setChanged] = useState<ClientBooking | null>(null);
  const [open, setOpen] = useState<'move' | 'cancel' | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const noticeBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (notice) noticeBox.current?.focus();
  }, [notice]);

  /** Sends a change and shows the result. Throws what the open dialog should tell. */
  async function change(kind: 'moved' | 'cancelled', path: string, body?: RescheduleRequest) {
    try {
      const result = await api<ManageBookingResponse>(path, { method: 'POST', headers: tokenHeader(token), body });
      setChanged(result.booking);
      setNotice({ kind, emailQueued: result.emailQueued === true });
    } catch (error) {
      if (!['cutoff_passed', 'invalid_transition'].includes(failureCode(error))) throw error;
      // The visit is not what this page still shows: load it again.
      setChanged(null);
      setNotice({ kind: 'refused', error });
      loaded.reload();
    }
    setOpen(null);
  }

  if (loaded.status === 'loading') {
    return (
      <ManageFrame>
        <LoadingState />
      </ManageFrame>
    );
  }
  if (loaded.status === 'error') {
    return (
      <ManageFrame>
        {failureCode(loaded.error) === 'not_found' ? (
          <LookupForm linkInvalid />
        ) : (
          <ErrorState embedded title={t.loadFailed} body={errorMessage(loaded.error, lang)} onRetry={loaded.reload} />
        )}
      </ManageFrame>
    );
  }

  const booking = changed ?? loaded.data.booking;
  const when = visitTime(booking.startsAt, lang);
  const rows = [
    [t.rowService, booking.serviceName[lang]],
    [t.rowSpecialist, booking.staffName],
    [t.rowWhen, `${when}–${localTime(booking.endsAt)}`],
    [t.rowDuration, fill(words.duration, { minutes: booking.durationMinutes })],
    [t.rowName, booking.clientName],
    [t.rowPrice, formatMoney(booking.priceKurus, lang)],
  ];

  function closedReason() {
    if (booking.status === 'cancelled') return t.cancelledNote;
    if (booking.status === 'confirmed') return fill(t.cutoffPassed, { when: visitTime(booking.changeUntil, lang) });
    return t.finalNote;
  }

  return (
    <ManageFrame booking={booking}>
      {notice ? (
        <div className="manage-notice" ref={noticeBox} tabIndex={-1}>
          {notice.kind === 'refused' ? (
            <Callout tone="negative">{errorMessage(notice.error, lang)}</Callout>
          ) : (
            <Callout tone="positive">
              <strong>{t[notice.kind]}</strong> {notice.emailQueued ? t.emailQueued : t.emailNotSent}
            </Callout>
          )}
        </div>
      ) : null}

      <section className="card stack" aria-label={t.title}>
        <dl className="manage-rows">
          {rows.flatMap(([label, value]) => [<dt key={label}>{label}</dt>, <dd key={`${label} value`}>{value}</dd>])}
        </dl>
        {booking.canChange ? (
          <>
            <p className="small muted">{fill(t.changeUntil, { when: visitTime(booking.changeUntil, lang) })}</p>
            {open === 'move' ? null : (
              <div className="actions">
                <button type="button" className="btn btn-primary" onClick={() => setOpen('move')}>
                  {t.move}
                </button>
                <button type="button" className="btn" onClick={() => setOpen('cancel')}>
                  {t.cancel}
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <Callout tone={booking.status === 'confirmed' ? 'warning' : 'info'}>{closedReason()}</Callout>
            <div className="actions">
              <Link className="btn" href="/book">
                {t.bookAgain}
              </Link>
            </div>
          </>
        )}
      </section>

      {booking.canChange && open === 'move' ? (
        <MoveVisit
          booking={booking}
          token={token}
          onMove={(body) => change('moved', '/api/bookings/manage/reschedule', body)}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {booking.canChange || booking.status === 'cancelled' ? null : <StudioContact />}
      {open === 'cancel' ? (
        <ConfirmDialog
          title={t.cancelTitle}
          confirmLabel={t.cancel}
          onConfirm={() => change('cancelled', '/api/bookings/manage/cancel')}
          onClose={() => setOpen(null)}
        >
          <p>{fill(t.cancelBody, { service: booking.serviceName[lang], when })}</p>
        </ConfirmDialog>
      ) : null}
    </ManageFrame>
  );
}
