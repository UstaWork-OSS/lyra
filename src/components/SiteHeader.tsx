'use client';

import Link from 'next/link';
import { usePathname, useSelectedLayoutSegment } from 'next/navigation';
import { useLang } from '@/components/LangProvider';
import { LangSwitch } from '@/components/LangSwitch';
import { useStudio } from '@/components/StudioProvider';

/** The visitor's header. The studio's pages bring a header of their own. */
export function SiteHeader() {
  const { words } = useLang();
  const studio = useStudio();
  const pathname = usePathname();
  const segment = useSelectedLayoutSegment();
  if (segment === '(studio)') return null;

  const name = studio.data?.business.name ?? words.product.name;
  const links = [
    { href: '/', label: words.nav.home },
    { href: '/book', label: words.nav.book },
    { href: '/manage', label: words.nav.manage },
    { href: '/signin', label: words.nav.signIn },
  ];
  return (
    <header className="site-header">
      <div className="container">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">
            {name.charAt(0)}
          </span>
          {name}
        </Link>
        <nav className="site-nav" aria-label={words.nav.main}>
          {links.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="head-tools">
          <LangSwitch />
          <Link className="btn btn-primary" href="/book">
            {words.nav.bookVisit}
          </Link>
        </div>
      </div>
    </header>
  );
}
