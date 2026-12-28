'use client';

import { useLang } from '@/components/LangProvider';
import { bookWords } from '../copy';

const STEPS = ['service', 'specialist', 'time', 'details', 'review'] as const;
export type Step = (typeof STEPS)[number];

type Props = { current: Step; disabled: boolean; onGo: (step: Step) => void };

/** Where the client is. The steps already done lead back to them. */
export function BookSteps({ current, disabled, onGo }: Props) {
  const { lang } = useLang();
  const t = bookWords[lang];
  const at = STEPS.indexOf(current);
  return (
    <ol className="book-steps" aria-label={t.stepsLabel}>
      {STEPS.map((step, index) => (
        <li key={step} aria-current={step === current ? 'step' : undefined}>
          {index < at ? (
            <button type="button" disabled={disabled} onClick={() => onGo(step)}>
              {t.steps[step]}
            </button>
          ) : (
            <span>{t.steps[step]}</span>
          )}
        </li>
      ))}
    </ol>
  );
}
