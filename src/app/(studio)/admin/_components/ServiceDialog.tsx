'use client';

import { useState, type FormEvent } from 'react';
import { Callout } from '@/components/Callout';
import { Dialog } from '@/components/Dialog';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { SelectField } from '@/components/SelectField';
import { SubmitButton } from '@/components/SubmitButton';
import { TextareaField } from '@/components/TextareaField';
import { api, errorMessage, fieldMessages } from '@/lib/api-client';
import type { AdminService, Category, ServiceInput, ServiceResponse } from '@/lib/contract';
import { useAction } from '@/lib/use-action';
import { adminWords } from '../copy';
import { focusFirstProblem, hasProblems, parsePrice, priceText, text, wholeNumber, type Problems } from '../form-values';

type Props = {
  /** Null for a new service. */
  service: AdminService | null;
  categories: Category[];
  onClose: () => void;
  onSaved: (service: AdminService) => void;
};

export function ServiceDialog({ service, categories, onClose, onSaved }: Props) {
  const { lang, words } = useLang();
  const all = adminWords[lang];
  const t = all.catalog;
  const [problems, setProblems] = useState<Problems>({});
  const { run, pending, error } = useAction((body: ServiceInput) =>
    service
      ? api<ServiceResponse>(`/api/admin/services/${encodeURIComponent(service.id)}`, { method: 'PATCH', body })
      : api<ServiceResponse>('/api/admin/services', { method: 'POST', body }),
  );
  const refused = fieldMessages(error, lang);
  const problem = (name: string) => problems[name] ?? refused[name] ?? refused[name.split('.')[0]];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const { required, invalid } = words.fieldErrors;
    const name = { en: text(form, 'name.en'), tr: text(form, 'name.tr') };
    const durationMinutes = wholeNumber(text(form, 'durationMinutes'), 1);
    const priceKurus = parsePrice(text(form, 'priceKurus'));
    const found: Problems = {
      'name.en': name.en ? undefined : required,
      'name.tr': name.tr ? undefined : required,
      durationMinutes: durationMinutes === null ? (text(form, 'durationMinutes') ? invalid : required) : undefined,
      priceKurus: priceKurus === null ? (text(form, 'priceKurus') ? invalid : required) : undefined,
    };
    setProblems(found);
    if (hasProblems(found) || durationMinutes === null || priceKurus === null) {
      focusFirstProblem(element);
      return;
    }
    const result = await run({
      categoryId: text(form, 'categoryId'),
      name,
      description: { en: text(form, 'description.en'), tr: text(form, 'description.tr') },
      durationMinutes,
      priceKurus,
      active: service?.active ?? true,
    });
    if (result?.ok) {
      onSaved(result.data.service);
      onClose();
    } else if (result) {
      focusFirstProblem(element);
    }
  }

  return (
    <Dialog title={service ? t.editService : t.newService} onClose={onClose} busy={pending} side>
      <form noValidate onSubmit={onSubmit}>
        <div className="modal-body">
          {error ? <Callout tone="negative">{errorMessage(error, lang)}</Callout> : null}
          <div className="grid-2">
            <Field label={all.nameEn} name="name.en" lang="en" defaultValue={service?.name.en} error={problem('name.en')} />
            <Field label={all.nameTr} name="name.tr" lang="tr" defaultValue={service?.name.tr} error={problem('name.tr')} />
          </div>
          <SelectField label={t.category} name="categoryId" defaultValue={service?.categoryId} error={problem('categoryId')}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name[lang]}
              </option>
            ))}
          </SelectField>
          <div className="grid-2">
            <Field
              label={t.durationMinutes}
              name="durationMinutes"
              inputMode="numeric"
              defaultValue={service?.durationMinutes}
              error={problem('durationMinutes')}
            />
            <Field
              label={t.priceLira}
              name="priceKurus"
              inputMode="decimal"
              hint={t.priceHint}
              defaultValue={service ? priceText(service.priceKurus) : undefined}
              error={problem('priceKurus')}
            />
          </div>
          <TextareaField
            label={t.descriptionEn}
            name="description.en"
            lang="en"
            optional
            defaultValue={service?.description.en}
            error={problem('description.en')}
          />
          <TextareaField
            label={t.descriptionTr}
            name="description.tr"
            lang="tr"
            optional
            defaultValue={service?.description.tr}
            error={problem('description.tr')}
          />
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" disabled={pending} onClick={onClose}>
            {words.ui.back}
          </button>
          <SubmitButton pending={pending}>{words.ui.save}</SubmitButton>
        </div>
      </form>
    </Dialog>
  );
}
