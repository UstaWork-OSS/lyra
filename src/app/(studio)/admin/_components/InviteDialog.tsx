'use client';

import { useState, type FormEvent } from 'react';
import { Callout } from '@/components/Callout';
import { Dialog } from '@/components/Dialog';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { SelectField } from '@/components/SelectField';
import { SubmitButton } from '@/components/SubmitButton';
import { errorMessage, fieldMessages } from '@/lib/api-client';
import type { AdminStaff, InviteStaffRequest, InviteStaffResponse } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { formatDate, localTime } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { adminWords } from '../copy';
import { focusFirstProblem, looksLikeEmail, text } from '../form-values';

type Props = {
  name: string;
  /** The sign-in so far. An active one gets a password link. */
  login: AdminStaff['login'];
  createLink: (body: InviteStaffRequest) => Promise<InviteStaffResponse>;
  /** created is true when a link was made, so the list is out of date. */
  onClose: (created: boolean) => void;
};

/** Makes the link with which someone chooses a password. The link is shown here once and kept nowhere. */
export function InviteDialog({ name, login, createLink, onClose }: Props) {
  const { lang, words } = useLang();
  const t = adminWords[lang].staff;
  const isReset = login?.status === 'active';
  const [emailProblem, setEmailProblem] = useState<string>();
  const [invite, setInvite] = useState<InviteStaffResponse | null>(null);
  const [copyResult, setCopyResult] = useState('');
  const { run, pending, error } = useAction(createLink);
  const refused = fieldMessages(error, lang);
  const title = fill(isReset ? t.resetTitle : t.inviteTitle, { name });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const email = text(form, 'email');
    const problem = !email ? words.fieldErrors.required : looksLikeEmail(email) ? undefined : words.fieldErrors.invalid;
    setEmailProblem(problem);
    if (problem) {
      focusFirstProblem(element);
      return;
    }
    // The role counts only for a first sign-in. Someone who already signs in keeps the
    // role they have on the server, also when this list is out of date.
    const role = isReset ? login.role : text(form, 'role') === 'admin' ? 'admin' : 'staff';
    const result = await run({ email, role });
    if (result?.ok) setInvite(result.data);
    else if (result) focusFirstProblem(element);
  }

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopyResult(t.copied);
    } catch {
      setCopyResult(t.copyFailed);
    }
  }

  if (invite) {
    return (
      <Dialog title={title} onClose={() => onClose(true)}>
        <div className="modal-body">
          <Callout tone="warning">{fill(t.linkOnce, { name })}</Callout>
          <Field
            label={t.link}
            name="inviteUrl"
            readOnly
            autoFocus
            value={invite.inviteUrl}
            hint={fill(t.expires, { date: formatDate(invite.expiresAt, lang), time: localTime(invite.expiresAt) })}
            onFocus={(event) => event.target.select()}
          />
          <p className="small" role="status">
            {copyResult}
          </p>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={() => onClose(true)}>
            {t.done}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => copyLink(invite.inviteUrl)}>
            {t.copyLink}
          </button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={title} onClose={() => onClose(false)} busy={pending}>
      <form noValidate onSubmit={onSubmit}>
        <div className="modal-body">
          {error ? <Callout tone="negative">{errorMessage(error, lang)}</Callout> : null}
          {isReset ? <p>{fill(t.resetBody, { name })}</p> : null}
          <Field
            label={t.email}
            name="email"
            type="email"
            autoComplete="off"
            readOnly={isReset}
            defaultValue={login?.email}
            error={emailProblem ?? refused.email}
          />
          {isReset ? null : (
            <SelectField label={t.role} name="role" hint={t.roleHint} defaultValue={login?.role ?? 'staff'} error={refused.role}>
              <option value="staff">{t.roles.staff}</option>
              <option value="admin">{t.roles.admin}</option>
            </SelectField>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" disabled={pending} onClick={() => onClose(false)}>
            {words.ui.back}
          </button>
          <SubmitButton pending={pending}>{t.createLink}</SubmitButton>
        </div>
      </form>
    </Dialog>
  );
}
