'use client';

import { useState, type FormEvent } from 'react';
import { Callout } from '@/components/Callout';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { SelectField } from '@/components/SelectField';
import { SubmitButton } from '@/components/SubmitButton';
import { api, errorMessage, fieldMessages } from '@/lib/api-client';
import type { EmailSettingsInput, EmailSettingsResponse } from '@/lib/contract';
import { useAction } from '@/lib/use-action';
import styles from '../admin.module.css';
import { adminWords } from '../copy';
import { focusFirstProblem, hasProblems, looksLikeEmail, text, wholeNumber, type Problems } from '../form-values';

type Props = {
  /** Null until an account is saved. The saved password itself never comes back. */
  settings: EmailSettingsResponse['settings'];
  onSaved: () => void;
  onRemove: () => void;
};

export function EmailForm({ settings, onSaved, onRemove }: Props) {
  const { lang, words } = useLang();
  const t = adminWords[lang].email;
  const [problems, setProblems] = useState<Problems>({});
  const { run, pending, error } = useAction((body: EmailSettingsInput) =>
    api<EmailSettingsResponse>('/api/admin/email', { method: 'PUT', body }),
  );
  const refused = fieldMessages(error, lang);
  const problem = (name: string) => problems[name] ?? refused[name];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const { required, invalid } = words.fieldErrors;
    const host = text(form, 'host');
    const port = text(form, 'port') === '465' ? 465 : 587;
    const username = text(form, 'username');
    const fromAddress = text(form, 'fromAddress');
    const reminderHours = wholeNumber(text(form, 'reminderHours'), 1);
    // Not trimmed: a space can be part of a password.
    const password = String(form.get('password') ?? '');
    // The saved password is only ever used with the account it was entered for. The server keeps the host in lower case.
    const keepsPassword =
      settings?.hasPassword && host.toLowerCase() === settings.host && port === settings.port && username === settings.username;
    const found: Problems = {
      host: host ? undefined : required,
      username: username ? undefined : required,
      password: password || keepsPassword ? undefined : required,
      fromAddress: !fromAddress ? required : looksLikeEmail(fromAddress) ? undefined : invalid,
      reminderHours: reminderHours === null ? invalid : undefined,
    };
    setProblems(found);
    if (hasProblems(found) || reminderHours === null) {
      focusFirstProblem(element);
      return;
    }
    const result = await run({
      host,
      port,
      username,
      ...(password ? { password } : {}),
      fromAddress,
      reminderHours,
    });
    if (result?.ok) {
      const field = element.elements.namedItem('password');
      if (field instanceof HTMLInputElement) field.value = '';
      onSaved();
    } else if (result) {
      focusFirstProblem(element);
    }
  }

  return (
    <form noValidate onSubmit={onSubmit}>
      <div className="card-body stack">
        {error ? <Callout tone="negative">{errorMessage(error, lang)}</Callout> : null}
        <div className="grid-2">
          <Field
            label={t.host}
            name="host"
            hint={t.hostHint}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={settings?.host}
            error={problem('host')}
          />
          <SelectField label={t.port} name="port" defaultValue={settings?.port ?? 587} error={problem('port')}>
            <option value={587}>587 (STARTTLS)</option>
            <option value={465}>465 (SSL/TLS)</option>
          </SelectField>
          <Field
            label={t.username}
            name="username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={settings?.username}
            error={problem('username')}
          />
          <Field
            label={t.signInLabel}
            name="password"
            type="password"
            autoComplete="new-password"
            hint={settings?.hasPassword ? t.signInKept : t.signInHint}
            error={problem('password')}
          />
          <Field
            label={t.from}
            name="fromAddress"
            type="email"
            hint={t.fromHint}
            autoComplete="off"
            defaultValue={settings?.fromAddress}
            error={problem('fromAddress')}
          />
          <Field
            label={t.reminder}
            name="reminderHours"
            inputMode="numeric"
            autoComplete="off"
            defaultValue={settings?.reminderHours ?? 24}
            error={problem('reminderHours')}
          />
        </div>
      </div>
      <div className="card-footer">
        {settings ? (
          <button type="button" className={`btn btn-danger ${styles.atStart}`} disabled={pending} onClick={onRemove}>
            {t.remove}
          </button>
        ) : null}
        <SubmitButton pending={pending}>{t.save}</SubmitButton>
      </div>
    </form>
  );
}
