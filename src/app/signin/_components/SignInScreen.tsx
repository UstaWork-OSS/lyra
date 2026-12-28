'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Callout } from '@/components/Callout';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { SubmitButton } from '@/components/SubmitButton';
import { api, errorMessage, failureCode } from '@/lib/api-client';
import type { SessionResponse, SetupStatusResponse, SignInRequest } from '@/lib/contract';
import { useApi } from '@/lib/use-api';
import styles from '../access.module.css';
import { accessWords } from '../copy';
import { useAccessForm } from '../use-access-form';
import { AccessFrame } from './AccessFrame';
import { ForgotPassword } from './ForgotPassword';

/** Sign-in. It leads to the setup while the studio has no administrator, and on to the studio with a session. */
export function SignInScreen({ next }: { next: string }) {
  const { lang } = useLang();
  const router = useRouter();
  const [view, setView] = useState<'start' | 'forgot' | 'returned'>('start');
  const session = useApi<SessionResponse>('/api/auth/session');
  const setup = useApi<SetupStatusResponse>('/api/auth/setup');
  const signedIn = session.status === 'ready';
  const setupNeeded = setup.data?.setupNeeded ?? false;
  const t = accessWords[lang];

  useEffect(() => {
    if (signedIn) window.location.replace(next);
    else if (setupNeeded) router.replace('/setup');
  }, [signedIn, setupNeeded, next, router]);

  if (view === 'forgot') return <ForgotPassword onBack={() => setView('returned')} />;
  const checking = session.status === 'loading' || setup.status === 'loading' || signedIn || setupNeeded;
  return (
    <AccessFrame key="sign-in" title={t.signIn.title} lead={t.signIn.lead} focusTitle={view === 'returned'}>
      {checking ? <LoadingState /> : <SignInForm next={next} onForgot={() => setView('forgot')} />}
    </AccessFrame>
  );
}

function SignInForm({ next, onForgot }: { next: string; onForgot: () => void }) {
  const { lang } = useLang();
  const t = accessWords[lang];
  const form = useAccessForm({
    asked: ['email', 'password'],
    goTo: next,
    send: ({ email, password }) => {
      const body: SignInRequest = { email, password };
      return api<SessionResponse>('/api/auth/signin', { method: 'POST', body });
    },
  });
  return (
    <>
      {form.error ? (
        <Callout tone="negative">
          {failureCode(form.error) === 'invalid_credentials' ? (
            <>
              <strong>{t.signIn.wrong}</strong> {t.signIn.wrongBody}
            </>
          ) : (
            errorMessage(form.error, lang)
          )}
        </Callout>
      ) : null}
      <form className="stack" method="post" noValidate onSubmit={form.onSubmit}>
        <Field label={t.fields.email} name="email" type="email" autoComplete="username" aria-required error={form.messages.email} />
        <div className={styles.password}>
          <Field
            label={t.fields.current}
            name="password"
            type="password"
            autoComplete="current-password"
            aria-required
            error={form.messages.password}
          />
          <button type="button" className={`btn btn-ghost btn-sm ${styles.forgot}`} onClick={onForgot}>
            {t.signIn.forgot}
          </button>
        </div>
        <SubmitButton block pending={form.pending}>
          {t.signIn.submit}
        </SubmitButton>
      </form>
    </>
  );
}
