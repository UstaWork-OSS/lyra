'use client';

import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  // A link of the site's own, such as the menu's, changes the address without
  // a hashchange; only the Navigation API tells. It does so while React is
  // committing, so the answer waits for the next task.
  const { navigation } = window as Window & { navigation?: EventTarget };
  const later = () => setTimeout(onChange);
  window.addEventListener('hashchange', onChange);
  window.addEventListener('popstate', onChange);
  navigation?.addEventListener('currententrychange', later);
  return () => {
    window.removeEventListener('hashchange', onChange);
    window.removeEventListener('popstate', onChange);
    navigation?.removeEventListener('currententrychange', later);
  };
}

/**
 * The private link's token. It lives in the address's fragment, which the
 * browser never sends to a server. '' without one; null until it can be read.
 */
export function useManageToken(): string | null {
  return useSyncExternalStore<string | null>(
    subscribe,
    () => window.location.hash.slice(1),
    () => null,
  );
}

/** Puts the token in the address, so a reload or a bookmark opens the booking again. */
export function keepManageToken(token: string) {
  window.location.replace(`#${token}`);
}

export function tokenHeader(token: string): Record<string, string> {
  return { 'x-booking-token': token };
}
