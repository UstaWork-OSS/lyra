'use client';

import type { ReactNode } from 'react';
import { useLang } from '@/components/LangProvider';

type Props = { children: ReactNode; pending?: boolean; block?: boolean };

/** A form's submit button. It cannot be pressed again while the form is being sent. */
export function SubmitButton({ children, pending = false, block = false }: Props) {
  const { words } = useLang();
  return (
    <button type="submit" className={`btn btn-primary${block ? ' btn-block' : ''}`} disabled={pending} aria-busy={pending}>
      {pending ? words.ui.working : children}
    </button>
  );
}
