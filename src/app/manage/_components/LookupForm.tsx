'use client';

import { useState, type FormEvent } from 'react';
import { Callout } from '@/components/Callout';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { SubmitButton } from '@/components/SubmitButton';
import { api, errorMessage, failureCode, fieldMessages } from '@/lib/api-client';
import type { LookupBookingRequest, LookupBookingResponse } from '@/lib/contract';
import { useAction } from '@/lib/use-action';
import { manageWords } from '../copy';
import { keepManageToken } from '../use-manage-token';

const NAMES = ['code', 'email'] as const;

/** Finds a booking by its code and email. linkInvalid: the private link opened before did not work. */
export function LookupForm({ linkInvalid = false }: { linkInvalid?: boolean }) {
  const { lang, words } = useLang();
  const t = manageWords[lang];
  const [values, setValues] = useState<LookupBookingRequest>({ code: '', email: '' });
  const [checked, setChecked] = useState(false);
  const lookup = useAction((body: LookupBookingRequest) => api<LookupBookingResponse>('/api/bookings/lookup', { method: 'POST', body }));
  const refused = fieldMessages(lookup.error, lang);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setChecked(true);
    const missing = NAMES.find((name) => !values[name].trim());
    if (missing) {
      const control = event.currentTarget.elements.namedItem(missing);
      if (control instanceof HTMLElement) control.focus();
      return;
    }
    const result = await lookup.run({ code: values.code.trim(), email: values.email.trim() });
    if (result?.ok) keepManageToken(result.data.manageToken);
  }

  const bind = (name: (typeof NAMES)[number]) => ({
    name,
    value: values[name],
    error: checked && !values[name].trim() ? words.fieldErrors.required : refused[name],
    onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }),
  });

  return (
    <form className="card stack" noValidate onSubmit={submit}>
      {linkInvalid ? <Callout tone="warning">{t.linkInvalid}</Callout> : null}
      <p className="muted">{t.lookupLead}</p>
      <Field label={t.code} hint={t.codeHint} required autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} {...bind('code')} />
      <Field label={t.email} type="email" required autoComplete="email" maxLength={254} {...bind('email')} />
      {lookup.error ? (
        <Callout tone="negative">{failureCode(lookup.error) === 'not_found' ? t.noMatch : errorMessage(lookup.error, lang)}</Callout>
      ) : null}
      <div className="actions">
        <SubmitButton pending={lookup.pending}>{t.find}</SubmitButton>
      </div>
    </form>
  );
}
