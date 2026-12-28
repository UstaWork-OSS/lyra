'use client';

import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { useLang } from '@/components/LangProvider';
import { useStudio } from '@/components/StudioProvider';
import { hoursLines } from '@/lib/format';
import styles from '../access.module.css';
import { accessWords } from '../copy';

type Props = {
  title: string;
  lead?: string;
  /** Moves the focus to the title, for a view that replaced another one. */
  focusTitle?: boolean;
  children: ReactNode;
};

/** The card and the panel beside it that sign-in, setup and the invitation share. */
export function AccessFrame({ title, lead, focusTitle = false, children }: Props) {
  const { lang, words } = useLang();
  const studio = useStudio();
  const heading = useRef<HTMLHeadingElement>(null);
  const t = accessWords[lang].aside;
  const name = studio.data?.business.name ?? words.product.name;
  const open = studio.data ? hoursLines(studio.data.hours, lang, words.footer.closed).filter((line) => !line.closed) : [];

  useEffect(() => {
    if (focusTitle) heading.current?.focus();
  }, [focusTitle]);

  return (
    <div className={styles.split}>
      <div className="auth">
        <div className="auth-card">
          <Link className="brand" href="/">
            <span className="brand-mark" aria-hidden="true">
              {name.charAt(0)}
            </span>
            {name}
          </Link>
          <div className="stack stack-2">
            <h1 className={styles.title} ref={heading} tabIndex={-1}>
              {title}
            </h1>
            {lead ? <p className="muted">{lead}</p> : null}
          </div>
          {children}
        </div>
      </div>
      <div className={styles.aside}>
        <h2>{t.title}</h2>
        <ul className={styles.points}>
          {Object.values(t.points).map((point) => (
            <li key={point}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m3.5 8.5 3 3 6-7" />
              </svg>
              {point}
            </li>
          ))}
        </ul>
        {open.map(({ text }) => (
          <p key={text} className="num">
            {text}
          </p>
        ))}
      </div>
    </div>
  );
}
