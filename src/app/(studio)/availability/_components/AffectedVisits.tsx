'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useSignedOut } from '@/app/(studio)/schedule/use-signed-out';
import { Callout } from '@/components/Callout';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useLang } from '@/components/LangProvider';
import { SelectField } from '@/components/SelectField';
import { SubmitButton } from '@/components/SubmitButton';
import { affectedVisits, errorMessage } from '@/lib/api-client';
import type { AffectedVisit, VisitChoice } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { useAction } from '@/lib/use-action';
import styles from '../availability.module.css';
import { availabilityWords } from '../copy';
import { choiceOf, colleagueValue, visitWhen } from '../staff-visits';

type Props = {
  title: string;
  lead: string;
  visits: AffectedVisit[];
  /** Whether a visit can stay where it is. */
  mayKeep?: boolean;
  submitLabel: string;
  /** Saves the change together with these choices. When it throws, the panel stays and shows why. */
  onResolve: (choices: VisitChoice[]) => Promise<void>;
  onBack: () => void;
};

/** The visits a change of hours or time off affects, with a choice for each before anything is saved. */
export function AffectedVisits({ title, lead, visits, mayKeep = false, submitLabel, onResolve, onBack }: Props) {
  const { lang, words } = useLang();
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { run, pending, error } = useAction(onResolve);
  useSignedOut(error);
  const t = availabilityWords[lang].resolve;
  const choiceFor = (visit: AffectedVisit) => choiceOf(visit, picked[visit.booking.id]);
  const choices = visits.flatMap((visit) => choiceFor(visit) ?? []);
  const cancelling = visits.filter((visit) => choiceFor(visit)?.action === 'cancel');

  // It appears after a press on a button elsewhere, so it takes the focus.
  useEffect(() => heading.current?.focus(), []);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setChecked(true);
    const open = visits.find((visit) => !choiceFor(visit));
    if (open) event.currentTarget.querySelector<HTMLElement>(`[name="visit-${open.booking.id}"]`)?.focus();
    else if (cancelling.length > 0) setConfirming(true);
    else void run(choices);
  }

  return (
    <>
      <form className={`callout callout-warning ${styles.resolve}`} aria-labelledby={id} noValidate onSubmit={onSubmit}>
        <div className="stack stack-3">
          <h2 className="card-title" id={id} ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <p>{lead}</p>
          <ul className={styles.affected}>
            {visits.map((visit) => {
              const { booking, specialists } = visit;
              const chosen = choiceFor(visit) !== null;
              return (
                <li key={booking.id}>
                  <div>
                    <span className="cell-primary">{booking.clientName}</span>
                    <span className="cell-sub">{visitWhen(booking, lang)}</span>
                    <span className="cell-sub">{booking.serviceName[lang]}</span>
                  </div>
                  <SelectField
                    label={fill(t.choice, { client: booking.clientName })}
                    name={`visit-${booking.id}`}
                    disabled={pending}
                    value={chosen ? picked[booking.id] : ''}
                    hint={specialists.length === 0 ? t.noColleague : undefined}
                    error={checked && !chosen ? words.fieldErrors.required : undefined}
                    onChange={({ target }) => setPicked((now) => ({ ...now, [booking.id]: target.value }))}
                  >
                    <option value="">{t.choose}</option>
                    {mayKeep ? <option value="keep">{t.keep}</option> : null}
                    {specialists.map((colleague) => (
                      <option key={colleague.id} value={colleagueValue(colleague.id)}>
                        {fill(t.reassign, { name: colleague.name })}
                      </option>
                    ))}
                    <option value="cancel">{t.cancel}</option>
                  </SelectField>
                </li>
              );
            })}
          </ul>
          {error ? (
            <Callout tone="negative">{affectedVisits(error).length > 0 ? t.changed : errorMessage(error, lang)}</Callout>
          ) : null}
          <div className="cluster">
            <button type="button" className="btn" disabled={pending} onClick={onBack}>
              {words.ui.back}
            </button>
            <SubmitButton pending={pending}>{submitLabel}</SubmitButton>
          </div>
        </div>
      </form>
      {confirming ? (
        <ConfirmDialog
          title={t.confirmTitle}
          confirmLabel={t.confirm}
          // run() never throws: a refusal closes the dialog and shows in the panel, beside the visits it is about.
          onConfirm={() => run(choices)}
          onClose={() => setConfirming(false)}
        >
          <ul>
            {cancelling.map(({ booking }) => (
              <li key={booking.id}>
                {booking.clientName}, {visitWhen(booking, lang)}
              </li>
            ))}
          </ul>
          <p>{t.confirmBody}</p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
