'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useLang } from '@/components/LangProvider';
import { api } from '@/lib/api-client';
import type { Category, DeleteCategoryResponse } from '@/lib/contract';
import { fill } from '@/lib/copy';
import styles from '../admin.module.css';
import { adminWords } from '../copy';
import { CategoryForm } from './CategoryForm';

type Props = { categories: Category[]; onChanged: (message: string) => void };

export function CategoryCard({ categories, onChanged }: Props) {
  const { lang } = useLang();
  const all = adminWords[lang];
  const t = all.catalog;
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  // A new key gives an empty form after each save.
  const [round, setRound] = useState(0);
  const nextOrder = Math.max(0, ...categories.map((category) => category.sortOrder)) + 1;

  return (
    <section className="card" aria-labelledby="admin-categories">
      <div className="card-header">
        <h2 className="card-title" id="admin-categories">
          {t.categories}
        </h2>
      </div>
      <div className="card-body stack">
        {categories.length === 0 ? <p className="small muted">{t.categoriesEmpty}</p> : null}
        <ul className={styles.list}>
          {categories.map((category) => (
            <li key={category.id}>
              <span>{category.name[lang]}</span>
              <span className={styles.rowActions}>
                <button
                  type="button"
                  className="btn btn-sm"
                  aria-label={fill(all.named, { action: all.edit, name: category.name[lang] })}
                  onClick={() => setEditing(category)}
                >
                  {all.edit}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  aria-label={fill(all.named, { action: all.delete, name: category.name[lang] })}
                  onClick={() => setDeleting(category)}
                >
                  {all.delete}
                </button>
              </span>
            </li>
          ))}
        </ul>
        <CategoryForm
          key={editing?.id ?? `new-${round}-${nextOrder}`}
          category={editing}
          nextOrder={nextOrder}
          onCancel={() => setEditing(null)}
          onSaved={(category) => {
            setEditing(null);
            setRound(round + 1);
            onChanged(fill(t.saved, { name: category.name[lang] }));
          }}
        />
      </div>
      {deleting ? (
        <ConfirmDialog
          title={fill(t.deleteTitle, { name: deleting.name[lang] })}
          confirmLabel={all.delete}
          onConfirm={async () => {
            await api<DeleteCategoryResponse>(`/api/admin/categories/${encodeURIComponent(deleting.id)}`, { method: 'DELETE' });
            if (editing?.id === deleting.id) setEditing(null);
            onChanged(fill(t.deleted, { name: deleting.name[lang] }));
          }}
          onClose={() => setDeleting(null)}
        >
          <p>{t.deleteBody}</p>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}
