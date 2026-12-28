'use client';

import { useLang } from '@/components/LangProvider';
import type { Specialist } from '@/lib/contract';
import { bookWords } from '../copy';
import { StepNav } from './StepNav';

type Props = {
  /** Those who offer the chosen service. */
  specialists: Specialist[];
  value: string;
  onChange: (id: string) => void;
  onBack: () => void;
  onNext: () => void;
};

export function SpecialistStep({ specialists, value, onChange, onBack, onNext }: Props) {
  const { lang } = useLang();
  const t = bookWords[lang];
  const options = [
    { id: 'any', name: t.any, line: t.anyNote },
    ...specialists.map(({ id, name, title }) => ({ id, name, line: title[lang] })),
  ];
  return (
    <div className="stack">
      <h2 tabIndex={-1}>{t.specialistTitle}</h2>
      {specialists.length === 0 ? (
        <p className="muted">{t.noSpecialist}</p>
      ) : (
        <div className="stack stack-2">
          {options.map(({ id, name, line }) => (
            <button key={id} type="button" className="book-opt" aria-pressed={id === value} onClick={() => onChange(id)}>
              <span>
                <strong>{name}</strong>
                <span className="cell-sub">{line}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      <StepNav onBack={onBack} ready={specialists.length > 0} onNext={onNext} />
    </div>
  );
}
