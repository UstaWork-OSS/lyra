'use client';

import { useEffect, type ReactNode } from 'react';
import { useLang } from '@/components/LangProvider';
import { StudioHeader } from '@/components/StudioHeader';
import { errorMessage, failureCode } from '@/lib/api-client';
import type { SessionResponse } from '@/lib/contract';
import { signInHref } from '@/lib/signin-link';
import { useApi } from '@/lib/use-api';

/**
 * The header around the studio's pages, for whoever is signed in. It protects
 * nothing: each page checks the session and the role on the server before it
 * renders. The page is always rendered here, so its own redirect takes effect.
 */
export function StudioFrame({ children }: { children: ReactNode }) {
  const { lang, words } = useLang();
  const session = useApi<SessionResponse>('/api/auth/session');
  const signedOut = session.status === 'error' && failureCode(session.error) === 'unauthenticated';

  useEffect(() => {
    if (signedOut) window.location.replace(signInHref(window.location.pathname + window.location.search));
  }, [signedOut]);

  function header() {
    if (session.status === 'ready') return <StudioHeader user={session.data.user} />;
    return (
      <div className="shell-top">
        <header className="topbar">
          {session.status === 'error' && !signedOut ? (
            <>
              <p className="small" role="alert">
                {errorMessage(session.error, lang)}
              </p>
              <button type="button" className="btn btn-sm" onClick={session.reload}>
                {words.error.retry}
              </button>
            </>
          ) : (
            <p className="small muted" role="status">
              {words.loading}
            </p>
          )}
        </header>
      </div>
    );
  }

  return (
    <>
      {header()}
      {children}
    </>
  );
}
