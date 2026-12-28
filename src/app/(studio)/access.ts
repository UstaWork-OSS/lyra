import { redirect } from 'next/navigation';
import type { SessionUser } from '@/lib/contract';
import { getSession } from '@/lib/server/session';
import { signInHref } from '@/lib/signin-link';

/**
 * Server components only: who is signed in. Anyone else goes to sign-in, and
 * back to path afterwards, before anything renders. A session that cannot be
 * checked throws, so a page is never shown on a doubt.
 */
export async function requireUser(path: string): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect(signInHref(path));
  return user;
}

/** As requireUser, and sends staff who are not administrators to the schedule. */
export async function requireAdmin(path: '/admin' | '/dashboard'): Promise<void> {
  const user = await requireUser(path);
  if (user.role !== 'admin') redirect('/schedule');
}
