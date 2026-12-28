'use client';

import Link from 'next/link';
import { useId } from 'react';
import { useLang } from '@/components/LangProvider';

type Props = {
  title?: string;
  body?: string;
  /** Offered as a "try again" button when given. */
  onRetry?: () => void;
  /** Part of a page that is otherwise fine: a smaller heading, no way home. */
  embedded?: boolean;
};

/** What a screen, or a part of one, shows when it could not be shown. */
export function ErrorState({ title, body, onRetry, embedded = false }: Props) {
  const { words } = useLang();
  const id = useId();
  const Heading = embedded ? 'h3' : 'h1';
  return (
    <section className="empty-state" role="alert" aria-labelledby={id}>
      <Heading id={id}>{title ?? words.error.title}</Heading>
      <p>{body ?? words.error.body}</p>
      <div className="actions">
        {onRetry ? (
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            {words.error.retry}
          </button>
        ) : null}
        {embedded ? null : (
          <Link className="btn" href="/">
            {words.error.home}
          </Link>
        )}
      </div>
    </section>
  );
}
