'use client';

import { Callout } from '@/components/Callout';
import { useLang } from '@/components/LangProvider';
import { SubmitButton } from '@/components/SubmitButton';
import { errorMessage } from '@/lib/api-client';
import { fill } from '@/lib/copy';
import { bookWords } from '../copy';
import type { Details } from '../details';
import { BookRows, type Row } from './BookRows';
import { StepNav } from './StepNav';

type Props = {
  rows: Row[];
  details: Details;
  price: string;
  cutoffHours: number;
  pending: boolean;
  error: unknown;
  onBack: () => void;
  onConfirm: () => void;
};

export function ReviewStep({ rows, details, price, cutoffHours, pending, error, onBack, onConfirm }: Props) {
  const { lang } = useLang();
  const t = bookWords[lang];
  const note = details.note.trim();
  const all = [
    ...rows,
    { label: t.rowName, value: details.name.trim() },
    { label: t.rowContact, value: `${details.email.trim()}, ${details.phone.trim()}` },
    ...(note ? [{ label: t.rowNote, value: note }] : []),
  ];
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        onConfirm();
      }}
    >
      <h2 tabIndex={-1}>{t.reviewTitle}</h2>
      <BookRows rows={all} />
      <Callout>
        <p>{fill(t.payNote, { price })}</p>
        <p>{fill(t.cutoffNote, { hours: cutoffHours })}</p>
      </Callout>
      {error ? <Callout tone="negative">{errorMessage(error, lang)}</Callout> : null}
      <StepNav onBack={onBack} pending={pending}>
        <SubmitButton pending={pending}>{t.confirm}</SubmitButton>
      </StepNav>
    </form>
  );
}
