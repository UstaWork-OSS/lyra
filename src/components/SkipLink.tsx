'use client';

import { useLang } from '@/components/LangProvider';

/** The first stop of the Tab key on every page. */
export function SkipLink() {
  const { words } = useLang();
  return (
    <a className="skip-link" href="#main">
      {words.nav.skip}
    </a>
  );
}
