'use client';

import Link from 'next/link';
import { AccessFrame } from '@/app/signin/_components/AccessFrame';
import { NewPasswordField } from '@/app/signin/_components/NewPasswordField';
import styles from '@/app/signin/access.module.css';
import { accessWords } from '@/app/signin/copy';
import { useAccessForm } from '@/app/signin/use-access-form';
import { Callout } from '@/components/Callout';
import { ErrorState } from '@/components/ErrorState';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { SubmitButton } from '@/components/SubmitButton';
import { api, errorMessage, failureCode } from '@/lib/api-client';
import type { SessionResponse, SetupRequest, SetupStatusResponse } from '@/lib/contract';
import { useApi } from '@/lib/use-api';

/** Creates the first administrator. Closed as soon as there is one. */
export function SetupScreen() {
  const { lang } = useLang();
  const setup = useApi<SetupStatusResponse>('/api/auth/setup');
  const t = accessWords[lang].setup;

  if (setup.status === 'ready' && !setup.data.setupNeeded) return <SetupClosed />;
  return (
    <AccessFrame title={t.title} lead={t.lead}>
      {setup.status === 'loading' ? <LoadingState /> : null}
      {setup.status === 'error' ? <ErrorState embedded body={errorMessage(setup.error, lang)} onRetry={setup.reload} /> : null}
      {setup.status === 'ready' ? <SetupForm /> : null}
    </AccessFrame>
  );
}

function SetupClosed() {
  const { lang } = useLang();
  const t = accessWords[lang].setup;
  return (
    <AccessFrame title={t.title} lead={t.done}>
      <Link className="btn btn-primary btn-block" href="/signin">
        {t.toSignIn}
      </Link>
    </AccessFrame>
  );
}

function SetupForm() {
  const { lang } = useLang();
  const t = accessWords[lang];
  const form = useAccessForm({
    asked: ['name', 'email', 'password'],
    newPassword: true,
    goTo: '/admin',
    send: ({ name, email, password }) => {
      const body: SetupRequest = { name, email, password };
      return api<SessionResponse>('/api/auth/setup', { method: 'POST', body });
    },
  });
  return (
    <>
      {form.error ? (
        <Callout tone="negative">
          {errorMessage(form.error, lang)}{' '}
          {failureCode(form.error) === 'setup_done' ? (
            <Link className={styles.link} href="/signin">
              {t.setup.toSignIn}
            </Link>
          ) : null}
        </Callout>
      ) : null}
      <form className="stack" method="post" noValidate onSubmit={form.onSubmit}>
        <Field label={t.fields.name} name="name" autoComplete="name" maxLength={120} aria-required error={form.messages.name} />
        <Field label={t.fields.email} name="email" type="email" autoComplete="username" aria-required error={form.messages.email} />
        <NewPasswordField error={form.messages.password} />
        <SubmitButton block pending={form.pending}>
          {t.setup.submit}
        </SubmitButton>
      </form>
    </>
  );
}
