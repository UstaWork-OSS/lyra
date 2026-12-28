'use client';

import { useLang } from '@/components/LangProvider';
import type { StudioResponse } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { formatMoney } from '@/lib/format';
import { bookWords } from '../copy';
import { StepNav } from './StepNav';

type Props = { studio: StudioResponse; value: string | null; onChange: (id: string) => void; onNext: () => void };

export function ServiceStep({ studio, value, onChange, onNext }: Props) {
  const { lang, words } = useLang();
  const groups = [...studio.categories]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((category) => ({ category, offered: studio.services.filter((service) => service.categoryId === category.id) }))
    .filter(({ offered }) => offered.length > 0);
  return (
    <div className="stack">
      <h2 tabIndex={-1}>{bookWords[lang].serviceTitle}</h2>
      {groups.map(({ category, offered }) => (
        <section key={category.id} className="stack stack-2" aria-labelledby={`book-category-${category.id}`}>
          <h3 id={`book-category-${category.id}`}>{category.name[lang]}</h3>
          {offered.map((service) => (
            <button
              key={service.id}
              type="button"
              className="book-opt"
              aria-pressed={service.id === value}
              onClick={() => onChange(service.id)}
            >
              <span>
                <strong>{service.name[lang]}</strong>
                <span className="cell-sub">{fill(words.duration, { minutes: service.durationMinutes })}</span>
              </span>
              <strong className="num">{formatMoney(service.priceKurus, lang)}</strong>
            </button>
          ))}
        </section>
      ))}
      <StepNav ready={value !== null} onNext={onNext} />
    </div>
  );
}
