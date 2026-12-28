'use client';

import { useEffect } from 'react';
import { failureCode } from '@/lib/api-client';
import { signInHref } from '@/lib/signin-link';

/** Goes to sign-in, and back here afterwards, when a request failed because the session ended. */
export function useSignedOut(error: unknown) {
  const signedOut = Boolean(error) && failureCode(error) === 'unauthenticated';
  useEffect(() => {
    if (signedOut) window.location.replace(signInHref(window.location.pathname + window.location.search));
  }, [signedOut]);
}
