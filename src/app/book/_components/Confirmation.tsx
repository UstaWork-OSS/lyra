'use client';

import Link from 'next/link';
import { Callout } from '@/components/Callout';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { useToast } from '@/components/ToastProvider';
import type { CreateBookingResponse } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { formatMoney } from '@/lib/format';
import { bookWords } from '../copy';
import { visitTime } from '../visit-time';
import { BookRows } from './BookRows';

type Props = { result: CreateBookingResponse; email: string; onAnother: () => void };

export function Confirmation({ result, email, onAnother }: Props) {
  const { lang, words } = useLang();
  const toast = useToast();
  const t = bookWords[lang];
  const { booking, manageToken, manageUrl, emailQueued } = result;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(manageUrl);
      toast(t.copied);
    } catch {
      toast(t.copyFailed, 'negative');
    }
  }

  return (
    <section className="card book-main stack" aria-labelledby="book-done-title">
      <h2 id="book-done-title" tabIndex={-1}>
        {t.doneTitle}
      </h2>
      <div>
        <p className="small muted">{t.code}</p>
        <p className="book-code">{booking.code}</p>
      </div>
      {emailQueued ? (
        <Callout tone="positive">{fill(t.emailQueued, { email })}</Callout>
      ) : (
        <Callout tone="warning">{t.emailNotSent}</Callout>
      )}
      <Field label={t.link} hint={t.linkNote} name="link" readOnly value={manageUrl} onFocus={(event) => event.target.select()} />
      <div className="actions">
        <button type="button" className="btn" onClick={copyLink}>
          {t.copyLink}
        </button>
      </div>
      <BookRows
        rows={[
          { label: t.rowService, value: booking.serviceName[lang] },
          { label: t.rowSpecialist, value: booking.staffName },
          { label: t.rowWhen, value: visitTime(booking.startsAt, lang) },
          { label: t.rowDuration, value: fill(words.duration, { minutes: booking.durationMinutes }) },
          { label: t.rowPrice, value: formatMoney(booking.priceKurus, lang) },
        ]}
      />
      <div className="actions">
        <Link className="btn btn-primary" href={`/manage#${manageToken}`}>
          {t.open}
        </Link>
        <button type="button" className="btn" onClick={onAnother}>
          {t.another}
        </button>
      </div>
    </section>
  );
}
