'use client';

import Link from 'next/link';
import { useLang } from '@/components/LangProvider';
import { useStudio } from '@/components/StudioProvider';
import { hoursLines } from '@/lib/format';

export function SiteFooter({ year }: { year: string }) {
  const { lang, words } = useLang();
  const studio = useStudio();
  const business = studio.data?.business;
  const name = business?.name ?? words.product.name;
  const hours = studio.data ? hoursLines(studio.data.hours, lang, words.footer.closed) : [];
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="foot-grid">
          <div className="stack">
            <Link className="brand" href="/">
              <span className="brand-mark" aria-hidden="true">
                {name.charAt(0)}
              </span>
              {name}
            </Link>
            <p className="muted small">{words.footer.about}</p>
          </div>
          <div className="stack">
            <h2>{words.footer.visit}</h2>
            <p className="small">{business?.address || words.home.place}</p>
            {business?.phone ? (
              <p className="small num">
                <a href={`tel:${business.phone.replace(/[^\d+]/g, '')}`}>{business.phone}</a>
              </p>
            ) : null}
            {business?.email ? (
              <p className="small">
                <a href={`mailto:${business.email}`}>{business.email}</a>
              </p>
            ) : null}
          </div>
          {hours.length > 0 ? (
            <div className="stack">
              <h2>{words.footer.hours}</h2>
              {hours.map(({ text }) => (
                <p key={text} className="small num">
                  {text}
                </p>
              ))}
            </div>
          ) : null}
          <nav className="stack" aria-label={words.nav.footer}>
            <h2>{words.nav.pages}</h2>
            <ul>
              <li>
                <Link href="/">{words.nav.home}</Link>
              </li>
              <li>
                <Link href="/book">{words.nav.bookVisit}</Link>
              </li>
              <li>
                <Link href="/manage">{words.nav.manage}</Link>
              </li>
              <li>
                <Link href="/signin">{words.nav.signIn}</Link>
              </li>
            </ul>
          </nav>
        </div>
        <p className="caption">
          © {year} {name}
        </p>
      </div>
    </footer>
  );
}
