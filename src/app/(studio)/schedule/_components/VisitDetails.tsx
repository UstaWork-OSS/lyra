'use client';

import { useState } from 'react';
import { Callout } from '@/components/Callout';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Dialog } from '@/components/Dialog';
import { useLang } from '@/components/LangProvider';
import { StatusBadge } from '@/components/StatusBadge';
import { api, errorMessage, failureCode } from '@/lib/api-client';
import type { BookingStatus, StaffBooking, StaffBookingResponse, UpdateStatusRequest } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { formatDate, formatMoney, localTime } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { scheduleWords } from '../copy';
import { statusActions } from '../schedule-view';
import styles from '../schedule.module.css';
import { useSignedOut } from '../use-signed-out';

type Props = {
  visit: StaffBooking;
  onClose: () => void;
  onChanged: (visit: StaffBooking) => void;
  /** The visit is no longer as shown here, so it has to be loaded again. */
  onStale: () => void;
};

/** Everything about one visit, and the status changes it allows now. */
export function VisitDetails({ visit, onClose, onChanged, onStale }: Props) {
  const { lang } = useLang();
  const [cancelling, setCancelling] = useState(false);
  const t = scheduleWords[lang];
  const when = `${formatDate(visit.startsAt, lang)}, ${localTime(visit.startsAt)}–${localTime(visit.endsAt)}`;

  async function send(status: BookingStatus) {
    const body: UpdateStatusRequest = { status };
    try {
      const path = `/api/staff/bookings/${encodeURIComponent(visit.id)}/status`;
      const { booking } = await api<StaffBookingResponse>(path, { method: 'PATCH', body });
      onChanged(booking);
    } catch (failure) {
      if (['invalid_transition', 'slot_taken'].includes(failureCode(failure))) onStale();
      throw failure;
    }
  }
  const { run, pending, error } = useAction(send);
  useSignedOut(error);

  const actions = statusActions(visit);
  return (
    <>
      <Dialog title={visit.clientName} onClose={onClose} busy={pending} side>
        <div className="modal-body">
          <dl className={styles.details}>
            <dt>{t.details.status}</dt>
            <dd>
              <StatusBadge status={visit.status} />
            </dd>
            <dt>{t.details.service}</dt>
            <dd>{visit.serviceName[lang]}</dd>
            <dt>{t.details.when}</dt>
            <dd>{when}</dd>
            <dt>{t.details.specialist}</dt>
            <dd>{visit.staffName}</dd>
            <dt>{t.details.phone}</dt>
            <dd>
              <a href={`tel:${visit.clientPhone.replace(/[^\d+]/g, '')}`}>{visit.clientPhone}</a>
            </dd>
            <dt>{t.details.email}</dt>
            <dd>
              <a href={`mailto:${visit.clientEmail}`}>{visit.clientEmail}</a>
            </dd>
            {visit.note ? (
              <>
                <dt>{t.details.note}</dt>
                <dd className={styles.note}>{visit.note}</dd>
              </>
            ) : null}
            <dt>{t.details.price}</dt>
            <dd>
              {formatMoney(visit.priceKurus, lang)}
              <span className="cell-sub">{t.payment}</span>
            </dd>
            <dt>{t.details.code}</dt>
            <dd>
              <span className="code">{visit.code}</span>
            </dd>
          </dl>
          {visit.status === 'cancelled' ? <Callout>{t.final}</Callout> : null}
          {error ? <Callout tone="negative">{errorMessage(error, lang)}</Callout> : null}
        </div>
        {actions.length > 0 ? (
          <div className={`modal-footer ${styles.actions}`}>
            {actions.map((status, index) => (
              <button
                key={status}
                type="button"
                className={`btn${index === 0 && status !== 'cancelled' ? ' btn-primary' : ''}`}
                disabled={pending}
                onClick={() => (status === 'cancelled' ? setCancelling(true) : void run(status))}
              >
                {visit.status === 'completed' && status === 'checked_in' ? t.undoCompleted : t.actions[status]}
              </button>
            ))}
          </div>
        ) : null}
      </Dialog>
      {cancelling ? (
        <ConfirmDialog
          title={t.cancelTitle}
          confirmLabel={t.actions.cancelled}
          onConfirm={() => send('cancelled')}
          onClose={() => setCancelling(false)}
        >
          <p>{fill(t.cancelBody, { client: visit.clientName, when })}</p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
