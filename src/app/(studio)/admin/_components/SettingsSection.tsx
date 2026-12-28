'use client';

import { useState, type FormEvent } from 'react';
import { Callout } from '@/components/Callout';
import { ErrorState } from '@/components/ErrorState';
import { Field } from '@/components/Field';
import { FieldFrame } from '@/components/FieldFrame';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { SelectField } from '@/components/SelectField';
import { useStudio } from '@/components/StudioProvider';
import { SubmitButton } from '@/components/SubmitButton';
import { useToast } from '@/components/ToastProvider';
import { api, errorMessage, fieldMessages } from '@/lib/api-client';
import type { SettingsInput, SettingsResponse } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { useAction } from '@/lib/use-action';
import { useApi } from '@/lib/use-api';
import styles from '../admin.module.css';
import { adminWords } from '../copy';
import { closesTooEarly, focusFirstProblem, hasProblems, looksLikeEmail, text, wholeNumber, type Problems } from '../form-values';
import { HoursCard } from './HoursCard';

/** The studio's details, opening hours and booking rules. */
export function SettingsSection() {
  const { lang } = useLang();
  const settings = useApi<SettingsResponse>('/api/admin/settings');
  if (settings.status === 'loading') return <LoadingState />;
  if (settings.status === 'error') {
    return (
      <ErrorState
        embedded
        title={adminWords[lang].settings.failed}
        body={errorMessage(settings.error, lang)}
        onRetry={settings.reload}
      />
    );
  }
  return <SettingsForm saved={settings.data} />;
}

function SettingsForm({ saved: { business, hours: savedHours, rules } }: { saved: SettingsResponse }) {
  const { lang, words } = useLang();
  const t = adminWords[lang].settings;
  const toast = useToast();
  const studio = useStudio();
  const [hours, setHours] = useState(() => [...savedHours].sort((a, b) => a.weekday - b.weekday));
  const [checked, setChecked] = useState(false);
  const [problems, setProblems] = useState<Problems>({});
  const { run, pending, error } = useAction((body: SettingsInput) => api<SettingsResponse>('/api/admin/settings', { method: 'PUT', body }));
  const refused = fieldMessages(error, lang);
  const refusedHours = Object.entries(refused).find(([name]) => name.split(/[.[]/)[0] === 'hours')?.[1];
  const intervals = [...new Set([15, 30, rules.slotIntervalMinutes])].sort((a, b) => a - b);

  /** The message for 'business.tagline.en', also when the server names only a part of that path. */
  function problem(name: string) {
    const parts = name.split('.');
    return problems[name] ?? refused[name] ?? refused[parts.slice(1).join('.')] ?? refused[parts.slice(0, 2).join('.')];
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const { required, invalid } = words.fieldErrors;
    const name = text(form, 'business.name');
    const address = text(form, 'business.address');
    const email = text(form, 'business.email');
    const minNoticeHours = wholeNumber(text(form, 'rules.minNoticeHours'));
    const windowDays = wholeNumber(text(form, 'rules.windowDays'), 1);
    const changeCutoffHours = wholeNumber(text(form, 'rules.changeCutoffHours'));
    const found: Problems = {
      'business.name': name ? undefined : required,
      'business.address': address ? undefined : required,
      'business.email': !email || looksLikeEmail(email) ? undefined : invalid,
      'rules.minNoticeHours': minNoticeHours === null ? invalid : undefined,
      'rules.windowDays': windowDays === null ? invalid : undefined,
      'rules.changeCutoffHours': changeCutoffHours === null ? invalid : undefined,
    };
    setProblems(found);
    setChecked(true);
    if (hasProblems(found) || hours.some(closesTooEarly) || minNoticeHours === null || windowDays === null || changeCutoffHours === null) {
      focusFirstProblem(element);
      return;
    }
    const result = await run({
      business: {
        name,
        tagline: { en: text(form, 'business.tagline.en'), tr: text(form, 'business.tagline.tr') },
        address,
        phone: text(form, 'business.phone') || null,
        email: email || null,
      },
      hours: hours.map((day) => (day.closed ? { ...day, open: null, close: null } : day)),
      rules: { slotIntervalMinutes: Number(text(form, 'rules.slotIntervalMinutes')), minNoticeHours, windowDays, changeCutoffHours },
    });
    if (result?.ok) {
      toast(t.saved);
      studio.reload();
    } else if (result) {
      focusFirstProblem(element);
    }
  }

  function amount(name: string, label: string, hint: string, unit: string, value: number) {
    return (
      <FieldFrame label={label} hint={hint} error={problem(name)}>
        {(control) => (
          <div className={styles.affix}>
            <span aria-hidden="true">{unit}</span>
            <input className="input" name={name} inputMode="numeric" autoComplete="off" defaultValue={value} {...control} />
          </div>
        )}
      </FieldFrame>
    );
  }

  return (
    <form className="stack" noValidate onSubmit={onSubmit}>
      <section className="card" aria-labelledby="admin-business">
        <div className="card-header">
          <h2 className="card-title" id="admin-business">
            {t.business}
          </h2>
        </div>
        <div className="card-body stack">
          <div className="grid-2">
            <Field label={t.name} name="business.name" defaultValue={business.name} error={problem('business.name')} />
            <Field label={t.address} name="business.address" defaultValue={business.address} error={problem('business.address')} />
            <Field
              label={t.taglineEn}
              name="business.tagline.en"
              lang="en"
              optional
              defaultValue={business.tagline.en}
              error={problem('business.tagline.en')}
            />
            <Field
              label={t.taglineTr}
              name="business.tagline.tr"
              lang="tr"
              optional
              defaultValue={business.tagline.tr}
              error={problem('business.tagline.tr')}
            />
            <Field
              label={t.phone}
              name="business.phone"
              type="tel"
              optional
              defaultValue={business.phone ?? ''}
              error={problem('business.phone')}
            />
            <Field
              label={t.email}
              name="business.email"
              type="email"
              optional
              defaultValue={business.email ?? ''}
              error={problem('business.email')}
            />
          </div>
          <p className="hint">{t.contactNote}</p>
        </div>
      </section>
      <div className={styles.two}>
        <HoursCard hours={hours} onChange={setHours} checked={checked} error={refusedHours} />
        <section className="card" aria-labelledby="admin-rules">
          <div className="card-header">
            <h2 className="card-title" id="admin-rules">
              {t.rules}
            </h2>
          </div>
          <div className="card-body stack">
            <SelectField
              label={t.interval}
              name="rules.slotIntervalMinutes"
              defaultValue={rules.slotIntervalMinutes}
              error={problem('rules.slotIntervalMinutes')}
            >
              {intervals.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {fill(t.minutes, { minutes })}
                </option>
              ))}
            </SelectField>
            {amount('rules.minNoticeHours', t.notice, t.noticeHint, t.unitHours, rules.minNoticeHours)}
            {amount('rules.windowDays', t.window, t.windowHint, t.unitDays, rules.windowDays)}
            {amount('rules.changeCutoffHours', t.cutoff, t.cutoffHint, t.unitHours, rules.changeCutoffHours)}
          </div>
        </section>
      </div>
      {error ? <Callout tone="negative">{errorMessage(error, lang)}</Callout> : null}
      <div className="cluster">
        <SubmitButton pending={pending}>{t.save}</SubmitButton>
      </div>
    </form>
  );
}
