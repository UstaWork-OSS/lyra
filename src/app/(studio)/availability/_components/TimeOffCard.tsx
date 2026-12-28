'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { useLang } from '@/components/LangProvider';
import { useToast } from '@/components/ToastProvider';
import { api } from '@/lib/api-client';
import type { DeleteTimeOffResponse, Lang, LocalDate, TimeOff } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { formatLocalDate } from '@/lib/format';
import styles from '../availability.module.css';
import { availabilityWords } from '../copy';
import { timeOffSpan } from '../week-draft';
import { TimeOffDialog } from './TimeOffDialog';

type Props = {
  timeOff: TimeOff[];
  today: LocalDate;
  /** Sent only for an administrator. */
  forStaffId?: string;
  onChanged: () => void;
};

/** '30 Dec 2026 – 2 Jan 2027', or '30 Dec 2026, 09:00–12:00' for part of a day. */
function whenText(off: TimeOff, lang: Lang): string {
  const { first, last, times } = timeOffSpan(off);
  const day = (date: LocalDate) => formatLocalDate(date, lang, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  if (first === last) return times ? `${day(first)}, ${times.start}–${times.end}` : day(first);
  return times ? `${day(first)}, ${times.start} – ${day(last)}, ${times.end}` : `${day(first)} – ${day(last)}`;
}

/** The planned time off, with adding and removing. */
export function TimeOffCard({ timeOff, today, forStaffId, onChanged }: Props) {
  const { lang } = useLang();
  const showToast = useToast();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<TimeOff | null>(null);
  const t = availabilityWords[lang].timeOff;
  const planned = [...timeOff].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));

  async function remove(off: TimeOff) {
    await api<DeleteTimeOffResponse>(`/api/staff/time-off/${encodeURIComponent(off.id)}`, { method: 'DELETE' });
    showToast(t.removed);
    onChanged();
  }

  return (
    <section className="card" aria-labelledby="time-off-title">
      <div className="card-header">
        <h2 className="card-title" id="time-off-title">
          {t.title}
        </h2>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setAdding(true)}>
          {t.add}
        </button>
      </div>
      <div className="card-body">
        {planned.length === 0 ? (
          <EmptyState title={t.empty} body={t.emptyBody} />
        ) : (
          <ul className={styles.offList}>
            {planned.map((off) => {
              const when = whenText(off, lang);
              return (
                <li key={off.id} className={styles.off}>
                  <div>
                    <span className="cell-primary">{when}</span>
                    {off.reason ? <span className="cell-sub">{off.reason}</span> : null}
                  </div>
                  <button type="button" className="btn btn-sm" aria-label={fill(t.removeNamed, { when })} onClick={() => setRemoving(off)}>
                    {t.remove}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {adding ? (
        <TimeOffDialog
          today={today}
          forStaffId={forStaffId}
          onClose={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            showToast(t.added);
            onChanged();
          }}
        />
      ) : null}
      {removing ? (
        <ConfirmDialog
          title={t.removeTitle}
          confirmLabel={t.removeConfirm}
          onConfirm={() => remove(removing)}
          onClose={() => setRemoving(null)}
        >
          <p>{fill(t.removeBody, { when: whenText(removing, lang) })}</p>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}
