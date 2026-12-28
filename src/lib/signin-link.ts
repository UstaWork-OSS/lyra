const STUDIO_PATHS = ['/schedule', '/availability', '/dashboard', '/admin'];
const ORIGIN = 'http://studio.invalid';

/** Where to go after signing in: the studio page that was asked for, never another site or page. */
export function safeNext(next: string | null | undefined): string {
  const fallback = STUDIO_PATHS[0];
  if (!next?.startsWith('/')) return fallback;
  let url: URL;
  try {
    url = new URL(next, ORIGIN);
  } catch {
    return fallback;
  }
  const known = STUDIO_PATHS.some((path) => url.pathname === path || url.pathname.startsWith(`${path}/`));
  return url.origin === ORIGIN && known ? `${url.pathname}${url.search}` : fallback;
}

/** The sign-in page's address, which brings the person back to the page they wanted: /signin?next=<path>. */
export function signInHref(next: string): string {
  return `/signin?${new URLSearchParams({ next: safeNext(next) })}`;
}
