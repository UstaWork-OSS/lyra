'use client';

import { useState, type FormEvent } from 'react';
import { Callout } from '@/components/Callout';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { SubmitButton } from '@/components/SubmitButton';
import { api, errorMessage, fieldMessages } from '@/lib/api-client';
import type { Category, CategoryInput, CategoryResponse } from '@/lib/contract';
import { useAction } from '@/lib/use-action';
import { adminWords } from '../copy';
import { focusFirstProblem, hasProblems, text, wholeNumber, type Problems } from '../form-values';

type Props = {
  /** Null for a new category. */
  category: Category | null;
  nextOrder: number;
  onCancel: () => void;
  onSaved: (category: Category) => void;
};

export function CategoryForm({ category, nextOrder, onCancel, onSaved }: Props) {
  const { lang, words } = useLang();
  const all = adminWords[lang];
  const t = all.catalog;
  const [problems, setProblems] = useState<Problems>({});
  const { run, pending, error } = useAction((body: CategoryInput) =>
    category
      ? api<CategoryResponse>(`/api/admin/categories/${encodeURIComponent(category.id)}`, { method: 'PATCH', body })
      : api<CategoryResponse>('/api/admin/categories', { method: 'POST', body }),
  );
  const refused = fieldMessages(error, lang);
  const problem = (name: string) => problems[name] ?? refused[name] ?? refused[name.split('.')[0]];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const name = { en: text(form, 'name.en'), tr: text(form, 'name.tr') };
    const sortOrder = wholeNumber(text(form, 'sortOrder'));
    const found: Problems = {
      'name.en': name.en ? undefined : words.fieldErrors.required,
      'name.tr': name.tr ? undefined : words.fieldErrors.required,
      sortOrder: sortOrder === null ? words.fieldErrors.invalid : undefined,
    };
    setProblems(found);
    if (hasProblems(found) || sortOrder === null) {
      focusFirstProblem(element);
      return;
    }
    const result = await run({ name, sortOrder });
    if (result?.ok) onSaved(result.data.category);
    else if (result) focusFirstProblem(element);
  }

  return (
    <form className="stack stack-3" noValidate onSubmit={onSubmit}>
      {error ? <Callout tone="negative">{errorMessage(error, lang)}</Callout> : null}
      <Field
        label={all.nameEn}
        name="name.en"
        lang="en"
        autoFocus={category !== null}
        defaultValue={category?.name.en}
        error={problem('name.en')}
      />
      <Field label={all.nameTr} name="name.tr" lang="tr" defaultValue={category?.name.tr} error={problem('name.tr')} />
      <Field
        label={t.order}
        name="sortOrder"
        inputMode="numeric"
        hint={t.orderHint}
        defaultValue={category?.sortOrder ?? nextOrder}
        error={problem('sortOrder')}
      />
      <div className="cluster">
        <SubmitButton pending={pending}>{category ? t.saveCategory : t.addCategory}</SubmitButton>
        {category ? (
          <button type="button" className="btn" disabled={pending} onClick={onCancel}>
            {t.cancelEdit}
          </button>
        ) : null}
      </div>
    </form>
  );
}
