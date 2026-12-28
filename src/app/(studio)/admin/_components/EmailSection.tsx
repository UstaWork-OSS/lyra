'use client';

import { useState } from 'react';
import { Callout } from '@/components/Callout';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { useToast } from '@/components/ToastProvider';
import { api, errorMessage } from '@/lib/api-client';
import type { EmailSettingsResponse, EmailTestResponse } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { useAction } from '@/lib/use-action';
import { useApi } from '@/lib/use-api';
import styles from '../admin.module.css';
import { adminWords } from '../copy';
import { EmailForm } from './EmailForm';

/** The account confirmations and reminders are sent from, with a test message. */
export function EmailSection() {
  const { lang, words } = useLang();
  const t = adminWords[lang].email;
  const toast = useToast();
  const email = useApi<EmailSettingsResponse>('/api/admin/email');
  const [removing, setRemoving] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const test = useAction(() => api<EmailTestResponse>('/api/admin/email/test', { method: 'POST' }));

  if (email.status === 'loading') return <LoadingState />;
  if (email.status === 'error') {
    return <ErrorState embedded title={t.failed} body={errorMessage(email.error, lang)} onRetry={email.reload} />;
  }
  const { configured, settings, failedCount } = email.data;

  function changed(message: string) {
    // An earlier test says nothing about the account as it is now.
    setSentTo(null);
    test.clearError();
    toast(message);
    email.reload();
  }

  async function sendTest() {
    setSentTo(null);
    const result = await test.run();
    if (result?.ok) setSentTo(result.data.sentTo);
  }

  return (
    <div className="stack">
      <Callout tone={configured ? 'info' : 'warning'}>{configured ? t.onNote : t.offNote}</Callout>
      {failedCount > 0 ? <Callout tone="warning">{fill(t.failedCount, { count: failedCount })}</Callout> : null}
      <div className={styles.two}>
        <section className="card" aria-labelledby="admin-email">
          <div className="card-header">
            <h2 className="card-title" id="admin-email">
              {t.title}
            </h2>
            <span className={`badge ${configured ? 'badge-positive' : ''}`}>{configured ? t.on : t.off}</span>
          </div>
          <EmailForm
            key={settings ? 'saved' : 'new'}
            settings={settings}
            onSaved={() => changed(t.saved)}
            onRemove={() => setRemoving(true)}
          />
        </section>
        <section className="card stack" aria-labelledby="admin-email-test">
          <h2 className="card-title" id="admin-email-test">
            {t.test}
          </h2>
          <p className="small muted">{configured ? t.testNote : t.testFirst}</p>
          <div>
            <button type="button" className="btn" disabled={!configured || test.pending} aria-busy={test.pending} onClick={sendTest}>
              {test.pending ? words.ui.working : t.sendTest}
            </button>
          </div>
          <div role="status">{sentTo ? <Callout tone="positive">{fill(t.testSent, { email: sentTo })}</Callout> : null}</div>
          {test.error ? <Callout tone="negative">{errorMessage(test.error, lang)}</Callout> : null}
        </section>
      </div>
      {removing ? (
        <ConfirmDialog
          title={t.removeTitle}
          confirmLabel={t.remove}
          onConfirm={async () => {
            await api<void>('/api/admin/email', { method: 'DELETE' });
            changed(t.removed);
          }}
          onClose={() => setRemoving(false)}
        >
          <p>{t.removeBody}</p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
