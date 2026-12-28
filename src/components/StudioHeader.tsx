'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { useLang } from '@/components/LangProvider';
import { LangSwitch } from '@/components/LangSwitch';
import { useStudio } from '@/components/StudioProvider';
import { useToast } from '@/components/ToastProvider';
import { api, errorMessage, failureCode } from '@/lib/api-client';
import type { SessionUser, SignOutResponse } from '@/lib/contract';
import { useAction } from '@/lib/use-action';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return [parts[0], parts.length > 1 ? parts.at(-1) : ''].map((part) => part?.charAt(0) ?? '').join('');
}

/** The header of the studio's own pages. Hiding a link here protects nothing: every page checks the role itself. */
export function StudioHeader({ user }: { user: Pick<SessionUser, 'name' | 'role'> }) {
  const { lang, words } = useLang();
  const studio = useStudio();
  const toast = useToast();
  const pathname = usePathname();
  const { run, pending } = useAction(() => api<SignOutResponse>('/api/auth/signout', { method: 'POST' }));

  useEffect(() => {
    // A page the browser kept for its back button is asked for again, so it never outlives the session.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  async function signOut() {
    const result = await run();
    if (!result) return;
    if (result.ok || failureCode(result.error) === 'unauthenticated') {
      // A full load, so nothing the studio's pages held stays in memory.
      window.location.replace('/signin');
    } else {
      toast(errorMessage(result.error, lang), 'negative');
    }
  }

  const name = studio.data?.business.name ?? words.product.name;
  const links = [
    { href: '/schedule', label: words.nav.schedule },
    { href: '/availability', label: words.nav.availability },
    ...(user.role === 'admin'
      ? [
          { href: '/dashboard', label: words.nav.dashboard },
          { href: '/admin', label: words.nav.admin },
        ]
      : []),
  ];
  return (
    <div className="shell-top">
      <header className="topbar">
        <Link className="brand" href="/schedule">
          <span className="brand-mark" aria-hidden="true">
            {name.charAt(0)}
          </span>
          {name}
        </Link>
        <nav className="pills" aria-label={words.nav.studio}>
          {links.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="head-tools">
          <LangSwitch />
          <div className="user">
            <span className="avatar" aria-hidden="true">
              {initials(user.name)}
            </span>
            <strong>{user.name}</strong>
          </div>
          <button type="button" className="btn btn-sm" disabled={pending} aria-busy={pending} onClick={signOut}>
            {pending ? words.ui.working : words.nav.signOut}
          </button>
        </div>
      </header>
    </div>
  );
}
