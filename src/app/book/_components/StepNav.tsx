'use client';

import type { ReactNode } from 'react';
import { useLang } from '@/components/LangProvider';
import { bookWords } from '../copy';

type Props = {
  onBack?: () => void;
  onNext?: () => void;
  /** The way on is closed until something is chosen. */
  ready?: boolean;
  pending?: boolean;
  /** A button of the step's own instead of Continue. */
  children?: ReactNode;
};

export function StepNav({ onBack, onNext, ready = true, pending = false, children }: Props) {
  const { lang, words } = useLang();
  return (
    <div className="book-nav">
      {onBack ? (
        <button type="button" className="btn" disabled={pending} onClick={onBack}>
          {words.ui.back}
        </button>
      ) : null}
      {children ?? (
        <button type="button" className="btn btn-primary" disabled={!ready} onClick={onNext}>
          {bookWords[lang].continue}
        </button>
      )}
    </div>
  );
}
