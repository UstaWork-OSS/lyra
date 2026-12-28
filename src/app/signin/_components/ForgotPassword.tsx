'use client';

import { useState, type FormEvent } from 'react';
import { Callout } from '@/components/Callout';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { useStudio } from '@/components/StudioProvider';
import { SubmitButton } from '@/components/SubmitButton';
import { api, errorMessage, failureCode, fieldMessages } from '@/lib/api-client';
import type { PasswordResetStatusResponse, RequestPasswordResetRequest } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { useAction } from '@/lib/use-action';
import { useApi } from '@/lib/use-api';
import { accessProblems, readAccessForm, type Problem } from '../access-fields';
import styles from '../access.module.css';
import { accessWords } from '../copy';
import { AccessFrame } from './AccessFrame';

/** Asks for a reset link by email or, while the studio sends no email, says who can make one. */
export function ForgotPassword({ onBack }: { onBack: () => void }) {
  const { lang, words } = useLang();
  const studio = useStudio();
  const status = useApi<PasswordResetStatusResponse>('/api/auth/reset');
  const [problem, setProblem] = useState<Problem>();
  const [sentTo, setSentTo] = useState('');
  const { run, pending, error } = useAction((email: string) => {
    const body: RequestPasswordResetRequest = { email, lang };
    return api<void>('/api/auth/reset', { method: 'POST', body });
  });
  const t = accessWords[lang];
  // When the question itself fails the form is shown: sending it gives the answer.
  const byEmail = status.data?.byEmail !== false && !(error && failureCode(error) === 'email_not_configured');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = readAccessForm(new FormData(form));
    const found = accessProblems(values, ['email'], false).email;
    setProblem(found);
    setSentTo('');
    if (found) {
      form.querySelector<HTMLElement>('[name="email"]')?.focus();
      return;
    }
    const result = await run(values.email);
    if (result?.ok) setSentTo(values.email);
  }

  function body() {
    if (status.status === 'loading') return <LoadingState />;
    if (!byEmail) return <p>{t.forgot.then}</p>;
    return (
      <>
        {error ? <Callout tone="negative">{errorMessage(error, lang)}</Callout> : null}
        <div>
          <form className="stack" method="post" noValidate onSubmit={onSubmit}>
            <Field
              label={t.fields.email}
              name="email"
              type="email"
              autoComplete="username"
              aria-required
              error={problem ? words.fieldErrors[problem] : fieldMessages(error, lang).email}
            />
            <SubmitButton block pending={pending}>
              {t.forgot.submit}
            </SubmitButton>
          </form>
          <div role="status">
            {sentTo ? (
              <div className={styles.sent}>
                <Callout tone="positive">
                  <strong>{t.forgot.sent}</strong>{' '}
                  {fill(t.forgot.sentBody, { email: sentTo, studio: studio.data?.business.name ?? words.product.name })}
                </Callout>
              </div>
            ) : null}
          </div>
        </div>
      </>
    );
  }

  const lead = byEmail ? t.forgot.lead : t.forgot.body;
  return (
    <AccessFrame title={t.forgot.title} lead={status.status === 'loading' ? undefined : lead} focusTitle>
      {body()}
      <button type="button" className="btn btn-block" onClick={onBack}>
        {t.forgot.back}
      </button>
    </AccessFrame>
  );
}
