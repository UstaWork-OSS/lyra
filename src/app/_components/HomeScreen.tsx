'use client';

import Link from 'next/link';
import { useLang } from '@/components/LangProvider';
import { useStudio } from '@/components/StudioProvider';
import { fill } from '@/lib/copy';
import { weekdayName } from '@/lib/format';
import { QuickTimes } from './QuickTimes';
import { ServiceCatalog } from './ServiceCatalog';
import { Team } from './Team';

export function HomeScreen() {
  const { lang, words } = useLang();
  const studio = useStudio();
  const t = words.home;
  const { business, rules, hours } = studio.data ?? {};
  return (
    <div className="stack stack-10">
      <section className="hero" aria-labelledby="home-title">
        <div className="hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">{t.place}</span>
            <h1 className="display" id="home-title">
              {t.titleStart} <span className="accent">{t.titleAccent}</span>.
            </h1>
            <p className="lead">{t.lead}</p>
            <div className="actions">
              <Link className="btn btn-primary" href="/book">
                {words.nav.bookVisit}
              </Link>
              <a className="btn" href="#home-services">
                {t.viewServices}
              </a>
            </div>
            <p className="muted small">{t.note}</p>
          </div>
          <QuickTimes />
        </div>
      </section>

      <section id="home-services" className="stack stack-6" aria-labelledby="home-services-title">
        <div className="section-head">
          <h2 className="section-title" id="home-services-title">
            {t.services}
          </h2>
          <p className="muted">{t.servicesLead}</p>
        </div>
        <ServiceCatalog />
      </section>

      <Team />

      <section className="grid-2" aria-labelledby="home-visit-title">
        <div className="card stack stack-3">
          <h2 id="home-visit-title">{t.visit}</h2>
          <p>{business?.address || t.place}</p>
          {business?.phone ? (
            <p className="num">
              <a href={`tel:${business.phone.replace(/[^\d+]/g, '')}`}>{business.phone}</a>
            </p>
          ) : null}
          {business?.email ? (
            <p>
              <a href={`mailto:${business.email}`}>{business.email}</a>
            </p>
          ) : null}
          <div className="callout" role="note">
            <p>
              <strong>{t.payTitle}</strong> {t.payBody}
            </p>
          </div>
        </div>
        <div className="card stack stack-3">
          <h3 className="title-xl">{t.hours}</h3>
          {hours ? (
            <dl className="stack stack-2">
              {[...hours]
                .sort((a, b) => a.weekday - b.weekday)
                .map((day) => (
                  <div key={day.weekday} className="hours-row">
                    <dt>{weekdayName(day.weekday, lang)}</dt>
                    <dd className="num">{day.closed || !day.open || !day.close ? t.closed : `${day.open}–${day.close}`}</dd>
                  </div>
                ))}
            </dl>
          ) : studio.status === 'error' ? (
            <p className="muted">{t.hoursFailed}</p>
          ) : (
            <div className="skeleton skeleton-card" aria-hidden="true" />
          )}
          {rules ? <p className="small muted">{fill(t.changes, { hours: rules.changeCutoffHours })}</p> : null}
        </div>
      </section>

      <section className="cta-band" aria-labelledby="home-cta-title">
        <div>
          <h2 id="home-cta-title">{t.ctaTitle}</h2>
          {rules ? <p>{fill(t.ctaBody, { interval: rules.slotIntervalMinutes, days: rules.windowDays })}</p> : null}
        </div>
        <Link className="btn" href="/book">
          {words.nav.bookVisit}
        </Link>
      </section>
    </div>
  );
}
