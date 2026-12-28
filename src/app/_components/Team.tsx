'use client';

import { useLang } from '@/components/LangProvider';
import { useStudio } from '@/components/StudioProvider';
import { fill } from '@/lib/copy';

/** The specialists. Left out while the studio has none to show. */
export function Team() {
  const { lang, words } = useLang();
  const studio = useStudio();
  const t = words.home;
  const specialists = studio.data?.specialists ?? [];
  if (specialists.length === 0) return null;
  return (
    <section className="stack stack-6" aria-labelledby="home-team-title">
      <div className="section-head">
        <h2 className="section-title" id="home-team-title">
          {t.team}
        </h2>
        <p className="muted">{t.teamLead}</p>
      </div>
      <div className="grid-4">
        {specialists.map((person) => (
          <article key={person.id} className="card stack stack-3">
            <div className="photo-space" aria-hidden="true" data-photo-space>
              {fill(t.portrait, { name: person.name })}
            </div>
            <div>
              <h3>{person.name}</h3>
              <p className="small muted">{person.title[lang]}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
