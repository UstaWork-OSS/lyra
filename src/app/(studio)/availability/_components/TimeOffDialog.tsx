'use client';

import { useState, type FormEvent } from 'react';
import { useSignedOut } from '@/app/(studio)/schedule/use-signed-out';
import { Callout } from '@/components/Callout';
import { Dialog } from '@/components/Dialog';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { SelectField } from '@/components/SelectField';
import { SubmitButton } from '@/components/SubmitButton';
import { affectedVisits, api, errorMessage, fieldMessages } from '@/lib/api-client';
import type { AffectedVisit, CreateTimeOffRequest, LocalDate, TimeOffResponse, VisitChoice } from '@/lib/contract';
import { useAction } from '@/lib/use-action';
import { availabilityWords } from '../copy';
import { withAsked } from '../staff-visits';
import { periodOf, timeOffProblems, timeOptions, type TimeOffDraft, type TimeOffProblems } from '../week-draft';
import { AffectedVisits } from './AffectedVisits';

const TIMES = timeOptions('00:00', '23:45');

type Props = { today: LocalDate; forStaffId?: string; onClose: () => void; onAdded: () => void };

/** Adds time off. When visits are in the way it lists them to resolve first. */
export function TimeOffDialog({ today, forStaffId, onClose, onAdded }: Props) {
  const { lang, words } = useLang();
  const [draft, setDraft] = useState<TimeOffDraft>({ from: '', to: '', wholeDays: true, startTime: '09:00', endTime: '13:00' });
  const [reason, setReason] = useState('');
  const [problems, setProblems] = useState<TimeOffProblems>({});
  const [conflicts, setConflicts] = useState<AffectedVisit[] | null>(null);
  const { run, pending, error } = useAction(send);
  useSignedOut(error);
  const all = availabilityWords[lang];
  const t = all.timeOff;

  /**
   * Adds the time off together with the choices. While a visit in it still needs
   * one the server adds and cancels nothing and names it, and it is shown to be resolved.
   */
  async function send(choices: VisitChoice[]) {
    const body: CreateTimeOffRequest = {
      ...periodOf(draft),
      ...(forStaffId ? { staffId: forStaffId } : {}),
      ...(reason.trim() ? { reason: reason.trim() } : {}),
      choices,
    };
    try {
      await api<TimeOffResponse>('/api/staff/time-off', { method: 'POST', body });
    } catch (failure) {
      const asked = affectedVisits(failure);
      if (asked.length > 0) setConflicts((shown) => withAsked(shown ?? [], asked));
      throw failure;
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const found = timeOffProblems(draft, today);
    setProblems(found);
    const first = (['from', 'to', 'endTime'] as const).find((name) => found[name]);
    if (first) {
      form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const result = await run([]);
    if (result?.ok) onAdded();
  }

  const change = (part: Partial<TimeOffDraft>) => setDraft((now) => ({ ...now, ...part }));
  const server = fieldMessages(error, lang);
  const toErrors = { required: words.fieldErrors.required, past: t.past, order: t.lastBeforeFirst };
  const timeOptionList = TIMES.map((time) => <option key={time}>{time}</option>);

  if (conflicts) {
    return (
      <Dialog title={t.dialog} onClose={onClose}>
        <div className="modal-body">
          <AffectedVisits
            title={all.resolve.offTitle}
            lead={all.resolve.offLead}
            visits={conflicts}
            submitLabel={all.resolve.offSubmit}
            onResolve={async (choices) => {
              await send(choices);
              onAdded();
            }}
            onBack={() => setConflicts(null)}
          />
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={t.dialog} onClose={onClose} busy={pending}>
      <form noValidate onSubmit={onSubmit}>
        <div className="modal-body">
          <div className="grid-2">
            <Field
              label={t.first}
              name="from"
              type="date"
              aria-required
              value={draft.from}
              error={problems.from ? words.fieldErrors.required : server.startDate}
              onChange={({ target }) => change({ from: target.value, ...(draft.to ? {} : { to: target.value }) })}
            />
            <Field
              label={t.last}
              name="to"
              type="date"
              aria-required
              min={draft.from || today}
              value={draft.to}
              error={problems.to ? toErrors[problems.to] : server.endDate}
              onChange={({ target }) => change({ to: target.value })}
            />
          </div>
          <label className="check">
            <input type="checkbox" checked={draft.wholeDays} onChange={({ target }) => change({ wholeDays: target.checked })} />
            {t.wholeDays}
          </label>
          {draft.wholeDays ? null : (
            <div className="grid-2">
              <SelectField
                label={t.startTime}
                name="startTime"
                value={draft.startTime}
                error={server.startTime}
                onChange={({ target }) => change({ startTime: target.value })}
              >
                {timeOptionList}
              </SelectField>
              <SelectField
                label={t.endTime}
                name="endTime"
                value={draft.endTime}
                error={problems.endTime ? t.endBeforeStart : server.endTime}
                onChange={({ target }) => change({ endTime: target.value })}
              >
                {timeOptionList}
              </SelectField>
            </div>
          )}
          <Field
            label={t.reason}
            name="reason"
            optional
            maxLength={200}
            placeholder={t.reasonExample}
            value={reason}
            error={server.reason}
            onChange={({ target }) => setReason(target.value)}
          />
          {error && affectedVisits(error).length === 0 ? <Callout tone="negative">{errorMessage(error, lang)}</Callout> : null}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" disabled={pending} onClick={onClose}>
            {t.cancel}
          </button>
          <SubmitButton pending={pending}>{t.submit}</SubmitButton>
        </div>
      </form>
    </Dialog>
  );
}
