'use client';

import { useState, type FormEvent } from 'react';
import { Callout } from '@/components/Callout';
import { Dialog } from '@/components/Dialog';
import { ErrorState } from '@/components/ErrorState';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { StatusBadge } from '@/components/StatusBadge';
import { SubmitButton } from '@/components/SubmitButton';
import { api, errorMessage, fieldMessages } from '@/lib/api-client';
import type { ClientDetailResponse, ClientSummary, UpdateClientRequest } from '@/lib/contract';
import { formatDate, formatMoney, localTime } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { useApi } from '@/lib/use-api';
import styles from '../admin.module.css';
import { adminWords } from '../copy';
import { focusFirstProblem, hasProblems, looksLikeEmail, text, type Problems } from '../form-values';

type Props = {
  summary: ClientSummary;
  onClose: () => void;
  onSaved: (client: ClientSummary) => void;
  /** Asks before erasing; this dialog makes way for that one. */
  onErase: (client: ClientSummary) => void;
};

/** One client's contact details, which can be corrected, and every visit they booked. */
export function ClientDialog({ summary, onClose, onSaved, onErase }: Props) {
  const { lang, words } = useLang();
  const t = adminWords[lang].clients;
  const path = `/api/admin/clients/${encodeURIComponent(summary.id)}`;
  const detail = useApi<ClientDetailResponse>(path);
  const [problems, setProblems] = useState<Problems>({});
  const { run, pending, error } = useAction((body: UpdateClientRequest) => api<ClientDetailResponse>(path, { method: 'PATCH', body }));
  const refused = fieldMessages(error, lang);
  const problem = (name: string) => problems[name] ?? refused[name];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const { required, invalid } = words.fieldErrors;
    const body = { name: text(form, 'name'), email: text(form, 'email'), phone: text(form, 'phone') };
    const found: Problems = {
      name: body.name ? undefined : required,
      email: !body.email ? required : looksLikeEmail(body.email) ? undefined : invalid,
      phone: body.phone ? undefined : required,
    };
    setProblems(found);
    if (hasProblems(found)) {
      focusFirstProblem(element);
      return;
    }
    const result = await run(body);
    if (result?.ok) {
      onSaved(result.data.client);
      onClose();
    } else if (result) {
      focusFirstProblem(element);
    }
  }

  function content() {
    if (detail.status !== 'ready') {
      return (
        <div className="modal-body">
          {detail.status === 'loading' ? (
            <LoadingState />
          ) : (
            <ErrorState embedded title={t.detailFailed} body={errorMessage(detail.error, lang)} onRetry={detail.reload} />
          )}
        </div>
      );
    }
    const { client } = detail.data;
    const visits = [...detail.data.bookings].sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
    return (
      <form noValidate onSubmit={onSubmit}>
        <div className="modal-body">
          {error ? <Callout tone="negative">{errorMessage(error, lang)}</Callout> : null}
          <Field label={t.name} name="name" autoComplete="off" defaultValue={client.name} error={problem('name')} />
          <div className="grid-2">
            <Field label={t.email} name="email" type="email" autoComplete="off" defaultValue={client.email} error={problem('email')} />
            <Field label={t.phone} name="phone" type="tel" autoComplete="off" defaultValue={client.phone} error={problem('phone')} />
          </div>
          <h3>{t.history}</h3>
          {visits.length > 0 ? (
            <ul className={styles.history}>
              {visits.map((visit) => (
                <li key={visit.id}>
                  <div>
                    <span className="cell-primary">{visit.serviceName[lang]}</span>
                    <span className="cell-sub">
                      {formatDate(visit.startsAt, lang, { day: 'numeric', month: 'long', year: 'numeric' })}, {localTime(visit.startsAt)}
                    </span>
                    <span className="cell-sub">
                      {visit.staffName} · {formatMoney(visit.priceKurus, lang)} · <span className="mono">{visit.code}</span>
                    </span>
                  </div>
                  <StatusBadge status={visit.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="small muted">{t.historyEmpty}</p>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className={`btn btn-danger ${styles.atStart}`} disabled={pending} onClick={() => onErase(client)}>
            {t.erase}
          </button>
          <button type="button" className="btn" disabled={pending} onClick={onClose}>
            {words.ui.back}
          </button>
          <SubmitButton pending={pending}>{words.ui.save}</SubmitButton>
        </div>
      </form>
    );
  }

  return (
    <Dialog title={summary.name} onClose={onClose} busy={pending} side>
      {content()}
    </Dialog>
  );
}
