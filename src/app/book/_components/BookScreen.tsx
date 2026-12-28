'use client';

import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { useStudio } from '@/components/StudioProvider';
import { errorMessage } from '@/lib/api-client';
import { bookWords } from '../copy';
import { BookFlow } from './BookFlow';

/** The booking page. What the address already chose comes in as serviceId and startsAt. */
export function BookScreen({ serviceId, startsAt }: { serviceId?: string; startsAt?: string }) {
  const { lang } = useLang();
  const studio = useStudio();
  const t = bookWords[lang];

  function content() {
    if (studio.status === 'loading') return <LoadingState />;
    if (studio.status === 'error') {
      return <ErrorState embedded title={t.loadFailed} body={errorMessage(studio.error, lang)} onRetry={studio.reload} />;
    }
    if (studio.data.services.length === 0) return <EmptyState title={t.closedTitle} body={t.closedBody} />;
    return <BookFlow studio={studio.data} initialServiceId={serviceId} initialStart={startsAt} />;
  }

  return (
    <div className="stack stack-6">
      <header className="stack stack-2">
        <p className="eyebrow">{t.eyebrow}</p>
        <h1>{t.title}</h1>
        <p className="muted">{t.lead}</p>
      </header>
      {content()}
    </div>
  );
}
