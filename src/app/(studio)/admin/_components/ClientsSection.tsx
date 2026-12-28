'use client';

import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DataTable, type Column } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { useToast } from '@/components/ToastProvider';
import { api, errorMessage } from '@/lib/api-client';
import type { ClientsResponse, ClientSummary, EraseClientResponse, Instant } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { formatDate } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import styles from '../admin.module.css';
import { adminWords } from '../copy';
import { ClientDialog } from './ClientDialog';
import { Pager } from './Pager';

type Open = { kind: 'detail' | 'erase'; client: ClientSummary };

const TYPING_MS = 300;

/** The client directory: search, one client's visits and details, and erasure. */
export function ClientsSection() {
  const { lang } = useLang();
  const all = adminWords[lang];
  const t = all.clients;
  const toast = useToast();
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Open | null>(null);
  const clients = useApi<ClientsResponse>(`/api/admin/clients?${new URLSearchParams({ q: query, page: String(page) })}`);
  const close = () => setOpen(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(typed.trim());
      setPage(1);
    }, TYPING_MS);
    return () => window.clearTimeout(timer);
  }, [typed]);

  function changed(message: string) {
    toast(message);
    clients.reload();
  }

  const day = (instant: Instant | null) =>
    instant ? formatDate(instant, lang, { day: 'numeric', month: 'short', year: 'numeric' }) : <span className="muted">{t.none}</span>;
  const columns: Column<ClientSummary>[] = [
    {
      id: 'client',
      header: t.client,
      cell: ({ name, email }) => (
        <>
          <span className="cell-primary">{name}</span>
          <span className="cell-sub">{email}</span>
        </>
      ),
    },
    { id: 'phone', header: t.phone, cell: ({ phone }) => <span className="num">{phone}</span> },
    { id: 'visits', header: t.visits, numeric: true, cell: ({ visitCount }) => visitCount },
    { id: 'last', header: t.lastVisit, cell: ({ lastVisitAt }) => day(lastVisitAt) },
    { id: 'next', header: t.nextVisit, cell: ({ nextVisitAt }) => day(nextVisitAt) },
    {
      id: 'actions',
      header: all.actions,
      cell: (client) => (
        <div className={styles.rowActions}>
          <button
            type="button"
            className="btn btn-sm"
            aria-label={fill(all.named, { action: t.open, name: client.name })}
            onClick={() => setOpen({ kind: 'detail', client })}
          >
            {t.open}
          </button>
        </div>
      ),
    },
  ];

  function results() {
    if (clients.status === 'loading') {
      return (
        <div className="card-body">
          <LoadingState />
        </div>
      );
    }
    if (clients.status === 'error') {
      return (
        <div className="card-body">
          <ErrorState embedded title={t.failed} body={errorMessage(clients.error, lang)} onRetry={clients.reload} />
        </div>
      );
    }
    const { clients: rows, total, pageSize } = clients.data;
    return (
      <>
        {rows.length > 0 ? (
          <DataTable caption={t.title} columns={columns} rows={rows} rowKey={(client) => client.id} />
        ) : (
          <div className="card-body">
            {query ? (
              <EmptyState
                title={t.noMatch}
                body={t.noMatchBody}
                action={
                  <button type="button" className="btn" onClick={() => setTyped('')}>
                    {t.clear}
                  </button>
                }
              />
            ) : (
              <EmptyState title={t.empty} body={t.emptyBody} />
            )}
          </div>
        )}
        <Pager summary={fill(t.total, { total })} page={page} total={total} pageSize={pageSize} onChange={setPage} />
      </>
    );
  }

  return (
    <section className="card" aria-labelledby="admin-clients">
      <div className="card-header">
        <h2 className="card-title" id="admin-clients">
          {t.title}
        </h2>
        <div className={styles.search}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            className="input"
            aria-label={t.search}
            placeholder={t.searchHint}
            autoComplete="off"
            maxLength={100}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </div>
      </div>
      {results()}
      {open?.kind === 'detail' ? (
        <ClientDialog
          summary={open.client}
          onClose={close}
          onSaved={(client) => changed(fill(t.saved, { name: client.name }))}
          onErase={(client) => setOpen({ kind: 'erase', client })}
        />
      ) : null}
      {open?.kind === 'erase' ? (
        <ConfirmDialog
          title={fill(t.eraseTitle, { name: open.client.name })}
          confirmLabel={t.erase}
          onConfirm={async () => {
            await api<EraseClientResponse>(`/api/admin/clients/${encodeURIComponent(open.client.id)}`, { method: 'DELETE' });
            setPage(1);
            changed(t.erased);
          }}
          onClose={close}
        >
          <p>{t.eraseBody}</p>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}
