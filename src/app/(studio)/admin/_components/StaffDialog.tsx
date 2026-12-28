'use client';

import { useState, type FormEvent } from 'react';
import { Callout } from '@/components/Callout';
import { Dialog } from '@/components/Dialog';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { SubmitButton } from '@/components/SubmitButton';
import { api, errorMessage, fieldMessages } from '@/lib/api-client';
import type { AdminService, AdminStaff, StaffInput, StaffMemberResponse } from '@/lib/contract';
import { useAction } from '@/lib/use-action';
import styles from '../admin.module.css';
import { adminWords } from '../copy';
import { focusFirstProblem, hasProblems, text, type Problems } from '../form-values';

type Props = {
  /** Null for a new specialist. */
  person: AdminStaff | null;
  services: AdminService[];
  onClose: () => void;
  onSaved: (person: AdminStaff) => void;
};

export function StaffDialog({ person, services, onClose, onSaved }: Props) {
  const { lang, words } = useLang();
  const all = adminWords[lang];
  const t = all.staff;
  const [problems, setProblems] = useState<Problems>({});
  const { run, pending, error } = useAction((body: StaffInput) =>
    person
      ? api<StaffMemberResponse>(`/api/admin/staff/${encodeURIComponent(person.id)}`, { method: 'PATCH', body })
      : api<StaffMemberResponse>('/api/admin/staff', { method: 'POST', body }),
  );
  const refused = fieldMessages(error, lang);
  const problem = (name: string) => problems[name] ?? refused[name] ?? refused[name.split('.')[0]];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const { required } = words.fieldErrors;
    const name = text(form, 'name');
    const title = { en: text(form, 'title.en'), tr: text(form, 'title.tr') };
    const found: Problems = {
      name: name ? undefined : required,
      'title.en': title.en ? undefined : required,
      'title.tr': title.tr ? undefined : required,
    };
    setProblems(found);
    if (hasProblems(found)) {
      focusFirstProblem(element);
      return;
    }
    const result = await run({ name, title, serviceIds: form.getAll('serviceIds').map(String), active: person?.active ?? true });
    if (result?.ok) {
      onSaved(result.data.staff);
      onClose();
    } else if (result) {
      focusFirstProblem(element);
    }
  }

  return (
    <Dialog title={person ? t.editTitle : t.add} onClose={onClose} busy={pending} side>
      <form noValidate onSubmit={onSubmit}>
        <div className="modal-body">
          {error ? <Callout tone="negative">{errorMessage(error, lang)}</Callout> : null}
          <Field label={t.name} name="name" autoComplete="off" defaultValue={person?.name} error={problem('name')} />
          <div className="grid-2">
            <Field label={t.titleEn} name="title.en" lang="en" defaultValue={person?.title.en} error={problem('title.en')} />
            <Field label={t.titleTr} name="title.tr" lang="tr" defaultValue={person?.title.tr} error={problem('title.tr')} />
          </div>
          <fieldset className={styles.checks} aria-describedby="admin-staff-services-hint">
            <legend className="label">{t.services}</legend>
            {services.map((service) => (
              <label key={service.id} className="check">
                <input
                  type="checkbox"
                  name="serviceIds"
                  value={service.id}
                  defaultChecked={person?.serviceIds.includes(service.id) ?? false}
                />
                <span>
                  {service.name[lang]}
                  {service.active ? null : <span className="muted"> ({all.inactive})</span>}
                </span>
              </label>
            ))}
            <p className="hint" id="admin-staff-services-hint">
              {services.length > 0 ? t.servicesHint : t.servicesNone}
            </p>
            {refused.serviceIds ? <p className="field-error">{refused.serviceIds}</p> : null}
          </fieldset>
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
