'use client';

import type { FormEvent } from 'react';
import { Callout } from '@/components/Callout';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { SubmitButton } from '@/components/SubmitButton';
import { TextareaField } from '@/components/TextareaField';
import type { FailureFields } from '@/lib/api-client';
import { bookWords } from '../copy';
import { DETAIL_NAMES, type Details } from '../details';
import { StepNav } from './StepNav';

type Name = (typeof DETAIL_NAMES)[number];
type Props = {
  details: Details;
  problems: FailureFields;
  /** The server refused some of the details. */
  refused: boolean;
  onChange: (name: Name, value: string) => void;
  onBack: () => void;
  /** Goes on when all is well; gives what is wrong. */
  onSubmit: () => FailureFields;
};

export function DetailsStep({ details, problems, refused, onChange, onBack, onSubmit }: Props) {
  const { lang, words } = useLang();
  const t = bookWords[lang];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = onSubmit();
    const first = DETAIL_NAMES.find((name) => found[name]);
    const control = first ? event.currentTarget.elements.namedItem(first) : null;
    if (control instanceof HTMLElement) control.focus();
  }

  const bind = (name: Name) => {
    const problem = problems[name];
    return {
      name,
      value: details[name],
      error: problem ? words.fieldErrors[problem] : undefined,
      onChange: (event: { target: { value: string } }) => onChange(name, event.target.value),
    };
  };

  return (
    <form className="stack" noValidate onSubmit={submit}>
      <h2 tabIndex={-1}>{t.detailsTitle}</h2>
      {refused ? <Callout tone="negative">{t.detailsRefused}</Callout> : null}
      <Field label={t.name} autoComplete="name" required maxLength={120} {...bind('name')} />
      <Field label={t.email} type="email" autoComplete="email" required maxLength={254} {...bind('email')} />
      <Field label={t.phone} hint={t.phoneHint} type="tel" autoComplete="tel" required maxLength={40} {...bind('phone')} />
      <TextareaField label={t.note} optional maxLength={500} {...bind('note')} />
      <p className="small muted">{t.privacy}</p>
      <StepNav onBack={onBack}>
        <SubmitButton>{t.continue}</SubmitButton>
      </StepNav>
    </form>
  );
}
