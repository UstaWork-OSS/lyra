'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DataTable, type Column } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { useStudio } from '@/components/StudioProvider';
import { useToast } from '@/components/ToastProvider';
import { api, errorMessage } from '@/lib/api-client';
import type { AdminService, CatalogResponse, ServiceInput, ServiceResponse } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { formatMoney } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { useApi } from '@/lib/use-api';
import styles from '../admin.module.css';
import { adminWords } from '../copy';
import { CategoryCard } from './CategoryCard';
import { ServiceDialog } from './ServiceDialog';

function setActive(service: AdminService, active: boolean) {
  const { categoryId, name, description, durationMinutes, priceKurus } = service;
  const body: ServiceInput = { categoryId, name, description, durationMinutes, priceKurus, active };
  return api<ServiceResponse>(`/api/admin/services/${encodeURIComponent(service.id)}`, { method: 'PATCH', body });
}

/** The services with their prices, and the categories they are in. */
export function CatalogSection() {
  const { lang, words } = useLang();
  const all = adminWords[lang];
  const t = all.catalog;
  const toast = useToast();
  const studio = useStudio();
  const catalog = useApi<CatalogResponse>('/api/admin/catalog');
  const [editing, setEditing] = useState<AdminService | 'new' | null>(null);
  const [deactivating, setDeactivating] = useState<AdminService | null>(null);
  const activation = useAction((service: AdminService) => setActive(service, true));

  if (catalog.status === 'loading') return <LoadingState />;
  if (catalog.status === 'error') {
    return <ErrorState embedded title={t.failed} body={errorMessage(catalog.error, lang)} onRetry={catalog.reload} />;
  }

  const categories = [...catalog.data.categories].sort((a, b) => a.sortOrder - b.sortOrder);
  const place = new Map(categories.map((category, index) => [category.id, { index, name: category.name[lang] }]));
  const services = [...catalog.data.services].sort(
    (a, b) =>
      (place.get(a.categoryId)?.index ?? 0) - (place.get(b.categoryId)?.index ?? 0) || a.name[lang].localeCompare(b.name[lang], lang),
  );

  function changed(message: string) {
    toast(message);
    catalog.reload();
    studio.reload();
  }

  async function activate(service: AdminService) {
    const result = await activation.run(service);
    if (!result) return;
    if (result.ok) changed(fill(t.activated, { name: service.name[lang] }));
    else toast(errorMessage(result.error, lang), 'negative');
  }

  const columns: Column<AdminService>[] = [
    {
      id: 'service',
      header: t.service,
      cell: ({ name }) => (
        <>
          <span className="cell-primary">{name[lang]}</span>
          <span className="cell-sub" lang={lang === 'en' ? 'tr' : 'en'}>
            {name[lang === 'en' ? 'tr' : 'en']}
          </span>
        </>
      ),
    },
    { id: 'category', header: t.category, cell: (service) => place.get(service.categoryId)?.name ?? '' },
    { id: 'duration', header: t.duration, numeric: true, cell: (service) => fill(words.duration, { minutes: service.durationMinutes }) },
    { id: 'price', header: t.price, numeric: true, cell: (service) => formatMoney(service.priceKurus, lang) },
    {
      id: 'status',
      header: all.status,
      cell: ({ active }) => <span className={`badge ${active ? 'badge-positive' : ''}`}>{active ? all.active : all.inactive}</span>,
    },
    {
      id: 'actions',
      header: all.actions,
      cell: (service) => {
        const toggle = service.active ? all.deactivate : all.activate;
        return (
          <div className={styles.rowActions}>
            <button
              type="button"
              className="btn btn-sm"
              aria-label={fill(all.named, { action: all.edit, name: service.name[lang] })}
              onClick={() => setEditing(service)}
            >
              {all.edit}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              aria-label={fill(all.named, { action: toggle, name: service.name[lang] })}
              disabled={activation.pending}
              onClick={() => (service.active ? setDeactivating(service) : activate(service))}
            >
              {toggle}
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className={styles.two}>
      <section className="card" aria-labelledby="admin-services">
        <div className="card-header">
          <h2 className="card-title" id="admin-services">
            {t.services}
          </h2>
          <button type="button" className="btn btn-primary btn-sm" disabled={categories.length === 0} onClick={() => setEditing('new')}>
            + {t.newService}
          </button>
        </div>
        {services.length > 0 ? (
          <DataTable caption={t.services} columns={columns} rows={services} rowKey={(service) => service.id} />
        ) : (
          <div className="card-body">
            <EmptyState title={t.empty} body={categories.length === 0 ? t.categoryFirst : t.emptyBody} />
          </div>
        )}
        <p className={`caption ${styles.pad}`}>{t.note}</p>
      </section>
      <CategoryCard categories={categories} onChanged={changed} />
      {editing ? (
        <ServiceDialog
          service={editing === 'new' ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={(service) => changed(fill(t.saved, { name: service.name[lang] }))}
        />
      ) : null}
      {deactivating ? (
        <ConfirmDialog
          title={fill(t.deactivateTitle, { name: deactivating.name[lang] })}
          confirmLabel={all.deactivate}
          onConfirm={async () => {
            await setActive(deactivating, false);
            changed(fill(t.deactivated, { name: deactivating.name[lang] }));
          }}
          onClose={() => setDeactivating(null)}
        >
          <p>{t.deactivateBody}</p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
