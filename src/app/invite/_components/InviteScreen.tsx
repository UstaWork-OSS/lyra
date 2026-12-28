'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { AccessFrame } from '@/app/signin/_components/AccessFrame';
import { NewPasswordField } from '@/app/signin/_components/NewPasswordField';
import { accessWords } from '@/app/signin/copy';
import { useAccessForm } from '@/app/signin/use-access-form';
import { Callout } from '@/components/Callout';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { SubmitButton } from '@/components/SubmitButton';
import { api, errorMessage, failureCode } from '@/lib/api-client';
import type { AcceptInviteRequest, SessionResponse } from '@/lib/contract';

function onHashChange(notify: () => void) {
  window.addEventListener('hashchange', notify);
  return () => window.removeEventListener('hashchange', notify);
}

/** Sets the password of an invited person. The token stays in the address's fragment, which no server is sent. */
export function InviteScreen() {
  const { lang } = useLang();
  // Null while the server renders: it never sees the fragment.
  const token = useSyncExternalStore<string | null>(
    onHashChange,
    () => window.location.hash.slice(1),
    () => null,
  );
  const t = accessWords[lang];

  if (token === '') {
    return (
      <AccessFrame title={t.invite.bad} lead={t.invite.badBody}>
        <Link className="btn btn-block" href="/signin">
          {t.setup.toSignIn}
        </Link>
      </AccessFrame>
    );
  }
  return (
    <AccessFrame title={t.invite.title} lead={t.invite.lead}>
      {token === null ? <LoadingState /> : <InviteForm key={token} token={token} />}
    </AccessFrame>
  );
}

function InviteForm({ token }: { token: string }) {
  const { lang } = useLang();
  const t = accessWords[lang].invite;
  const form = useAccessForm({
    asked: ['password'],
    newPassword: true,
    goTo: '/schedule',
    send: ({ password }) => {
      const body: AcceptInviteRequest = { token, password };
      return api<SessionResponse>('/api/auth/invite', { method: 'POST', body });
    },
  });
  const badLink = form.error !== null && (failureCode(form.error) === 'not_found' || form.messages.token !== undefined);
  return (
    <>
      {form.error ? (
        <Callout tone="negative">
          {badLink ? (
            <>
              <strong>{t.bad}</strong> {t.badBody}
            </>
          ) : (
            errorMessage(form.error, lang)
          )}
        </Callout>
      ) : null}
      <form className="stack" method="post" noValidate onSubmit={form.onSubmit}>
        <NewPasswordField error={form.messages.password} />
        <SubmitButton block pending={form.pending}>
          {t.submit}
        </SubmitButton>
      </form>
    </>
  );
}
