'use client';

import Link from 'next/link';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { useLang } from '@/components/LangProvider';
import { useStudio } from '@/components/StudioProvider';
import { errorMessage } from '@/lib/api-client';
import { bookingHref } from '@/lib/booking-link';
import { fill } from '@/lib/copy';
import { formatMoney } from '@/lib/format';

/** The bookable services by category, each with its duration and price. */
export function ServiceCatalog() {
  const { lang, words } = useLang();
  const studio = useStudio();
  const t = words.home;

  if (studio.status === 'error') {
    return <ErrorState embedded title={t.servicesFailed} body={errorMessage(studio.error, lang)} onRetry={studio.reload} />;
  }
  if (studio.status === 'loading') {
    return (
      <div>
        <p className="visually-hidden" role="status">
          {words.loading}
        </p>
        <div className="grid-3" aria-hidden="true">
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-card" />
        </div>
      </div>
    );
  }

  const { categories, services } = studio.data;
  if (services.length === 0) return <EmptyState title={t.servicesEmpty} body={t.servicesEmptyBody} />;
  const groups = [...categories]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((category) => ({ category, offered: services.filter((service) => service.categoryId === category.id) }))
    .filter(({ offered }) => offered.length > 0);
  return (
    <div className="stack stack-8">
      {groups.map(({ category, offered }) => (
        <div key={category.id} className="stack">
          <h3>{category.name[lang]}</h3>
          <div className="grid-3">
            {offered.map((service) => (
              <article key={service.id} className="service-card">
                <span className="service-badge">{fill(words.duration, { minutes: service.durationMinutes })}</span>
                <h4>{service.name[lang]}</h4>
                {service.description[lang] ? <p>{service.description[lang]}</p> : null}
                <div className="spread">
                  <span className="service-price num">{formatMoney(service.priceKurus, lang)}</span>
                  <Link
                    className="btn btn-sm"
                    href={bookingHref(service.id)}
                    aria-label={fill(t.bookService, { service: service.name[lang] })}
                  >
                    {words.nav.book}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
