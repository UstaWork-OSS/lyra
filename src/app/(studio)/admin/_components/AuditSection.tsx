'use client';

import { useState } from 'react';
import { DataTable, type Column } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { errorMessage } from '@/lib/api-client';
import type { AuditEntry, AuditResponse } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { formatDate, localTime } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import styles from '../admin.module.css';
import { adminWords } from '../copy';
import { Pager } from './Pager';

/** Who changed what and when, newest first. */
export function AuditSection() {
  const { lang } = useLang();
  const t = adminWords[lang].audit;
  const [page, setPage] = useState(1);
  const audit = useApi<AuditResponse>(`/api/admin/audit?${new URLSearchParams({ page: String(page) })}`);

  const columns: Column<AuditEntry>[] = [
    {
      id: 'at',
      header: t.at,
      cell: ({ at }) => (
        <time dateTime={at}>
          {formatDate(at, lang, { day: 'numeric', month: 'short', year: 'numeric' })}, {localTime(at)}
        </time>
      ),
    },
    { id: 'actor', header: t.actor, cell: ({ actorName }) => (actorName === 'client' ? t.client : actorName) },
    { id: 'action', header: t.action, cell: ({ action }) => <span className="cell-primary">{t.actions[action]}</span> },
    { id: 'subject', header: t.subject, cell: ({ subject }) => subject },
  ];

  function results() {
    if (audit.status === 'loading') {
      return (
        <div className="card-body">
          <LoadingState />
        </div>
      );
    }
    if (audit.status === 'error') {
      return (
        <div className="card-body">
          <ErrorState embedded title={t.failed} body={errorMessage(audit.error, lang)} onRetry={audit.reload} />
        </div>
      );
    }
    const { entries, total, pageSize } = audit.data;
    return (
      <>
        {entries.length > 0 ? (
          <DataTable caption={t.title} columns={columns} rows={entries} rowKey={(entry) => entry.id} />
        ) : (
          <div className="card-body">
            <EmptyState title={t.empty} body={t.emptyBody} />
          </div>
        )}
        <Pager summary={fill(t.total, { total })} page={page} total={total} pageSize={pageSize} onChange={setPage} />
      </>
    );
  }

  return (
    <section className="card" aria-labelledby="admin-audit">
      <div className="card-header">
        <h2 className="card-title" id="admin-audit">
          {t.title}
        </h2>
      </div>
      <p className={`caption ${styles.pad}`}>{t.note}</p>
      {results()}
    </section>
  );
}
