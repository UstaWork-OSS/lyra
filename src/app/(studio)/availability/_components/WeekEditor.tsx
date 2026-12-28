'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSignedOut } from '@/app/(studio)/schedule/use-signed-out';
import { Callout } from '@/components/Callout';
import { useLang } from '@/components/LangProvider';
import { useToast } from '@/components/ToastProvider';
import { affectedVisits, api, errorMessage } from '@/lib/api-client';
import type {
  AffectedVisit,
  BusinessHours,
  StaffAvailabilityResponse,
  TimeRange,
  UpdateWorkHoursRequest,
  VisitChoice,
  Weekday,
  WorkDay,
} from '@/lib/contract';
import { fill } from '@/lib/copy';
import { weekdayName } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import styles from '../availability.module.css';
import { availabilityWords } from '../copy';
import { withAsked } from '../staff-visits';
import { dayProblem, fullWeek, sameWeek, timeOptions, withAnotherRange } from '../week-draft';
import { AffectedVisits } from './AffectedVisits';

type Props = {
  availability: StaffAvailabilityResponse;
  studioHours: BusinessHours[];
  /** Sent only for an administrator; others can change only their own week. */
  forStaffId?: string;
  /** Told whether there are edits that are not saved. */
  onEdited: (edited: boolean) => void;
};

/** The working intervals of each weekday, saved together once every affected visit has a choice. */
export function WeekEditor({ availability, studioHours, forStaffId, onEdited }: Props) {
  const { lang, words } = useLang();
  const showToast = useToast();
  const list = useRef<HTMLDivElement>(null);
  const [saved, setSaved] = useState(() => fullWeek(availability.week));
  const [week, setWeek] = useState(saved);
  /** Visits waiting for a choice; the week stays as it is meanwhile. */
  const [affected, setAffected] = useState<AffectedVisit[] | null>(null);
  const { run, pending, error, clearError } = useAction(store);
  useSignedOut(error);
  const t = availabilityWords[lang].hours;
  const resolve = availabilityWords[lang].resolve;
  const locked = pending || affected !== null;
  const edited = !sameWeek(week, saved);

  // Before the next event, so choosing another specialist at once still asks about the edits.
  useLayoutEffect(() => onEdited(edited), [edited, onEdited]);

  useEffect(() => {
    if (!edited) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [edited]);

  function setRanges(weekday: Weekday, ranges: TimeRange[]) {
    setWeek((days) => days.map((day) => (day.weekday === weekday ? { weekday, ranges } : day)));
  }

  /**
   * Saves the week together with the choices. While a visit still needs one the
   * server saves nothing and names it, and it is shown to be resolved.
   */
  async function store(choices: VisitChoice[]) {
    const body: UpdateWorkHoursRequest = { ...(forStaffId ? { staffId: forStaffId } : {}), week: fullWeek(week), choices };
    let result: StaffAvailabilityResponse;
    try {
      result = await api<StaffAvailabilityResponse>('/api/staff/availability', { method: 'PUT', body });
    } catch (failure) {
      const asked = affectedVisits(failure);
      if (asked.length > 0) setAffected((shown) => withAsked(shown ?? [], asked));
      throw failure;
    }
    const next = fullWeek(result.week);
    setSaved(next);
    setWeek(next);
    setAffected(null);
    showToast(fill(t.saved, { name: result.staffName }));
  }

  async function save() {
    const wrong = week.find(({ ranges }) => dayProblem(ranges));
    if (wrong) {
      list.current?.querySelector<HTMLElement>(`[data-day="${wrong.weekday}"] select`)?.focus();
      return;
    }
    await run([]);
  }

  function row({ weekday, ranges }: WorkDay) {
    const day = weekdayName(weekday, lang);
    const hours = studioHours.find((entry) => entry.weekday === weekday);
    const bounds = hours && !hours.closed && hours.open && hours.close ? { start: hours.open, end: hours.close } : null;
    const problem = dayProblem(ranges);
    const errorId = `hours-error-${weekday}`;
    const more = bounds ? withAnotherRange(ranges, bounds.start, bounds.end) : null;
    const before = saved.find((entry) => entry.weekday === weekday)?.ranges ?? [];

    const timeSelect = (index: number, side: 'start' | 'end') => (
      <select
        className="select"
        aria-label={fill(t[side], { day, number: index + 1 })}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? errorId : undefined}
        disabled={locked}
        value={ranges[index][side]}
        onChange={({ target }) => setRanges(weekday, ranges.map((range, at) => (at === index ? { ...range, [side]: target.value } : range)))}
      >
        {timeOptions(bounds?.start ?? '00:00', bounds?.end ?? '23:45', [ranges[index][side]]).map((time) => (
          <option key={time}>{time}</option>
        ))}
      </select>
    );

    return (
      <div key={weekday} className={styles.day} data-day={weekday}>
        <h3 className={styles.dayName}>{day}</h3>
        <input
          type="checkbox"
          role="switch"
          className={styles.switch}
          aria-label={fill(t.works, { day })}
          checked={ranges.length > 0}
          disabled={locked || (!bounds && ranges.length === 0)}
          onChange={({ target }) => {
            if (!target.checked) setRanges(weekday, []);
            else setRanges(weekday, before.length > 0 ? before : bounds ? [bounds] : []);
          }}
        />
        <div className={styles.times}>
          {!bounds || ranges.length === 0 ? <p className={styles.rest}>{bounds ? t.off : t.closed}</p> : null}
          {ranges.map((_, index) => (
            <div key={index} className={styles.range}>
              {timeSelect(index, 'start')}
              <span aria-hidden="true">–</span>
              {timeSelect(index, 'end')}
              {ranges.length > 1 ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  aria-label={fill(t.removeFrom, { day, number: index + 1 })}
                  disabled={locked}
                  onClick={(event) => {
                    // This button goes away, so the focus moves to the day's switch.
                    event.currentTarget.closest('[data-day]')?.querySelector('input')?.focus();
                    setRanges(weekday, ranges.filter((__, at) => at !== index));
                  }}
                >
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <path d="m4 4 8 8M12 4l-8 8" />
                  </svg>
                </button>
              ) : null}
            </div>
          ))}
          {problem ? (
            <p className="field-error" id={errorId} role="alert">
              {t[problem]}
            </p>
          ) : null}
          {ranges.length > 0 && more && !problem ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label={fill(t.addTo, { day })}
              disabled={locked}
              onClick={() => setRanges(weekday, more)}
            >
              + {t.add}
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <>
      {affected ? (
        <AffectedVisits
          title={resolve.hoursTitle}
          lead={resolve.hoursLead}
          visits={affected}
          mayKeep
          submitLabel={resolve.hoursSubmit}
          onResolve={store}
          onBack={() => setAffected(null)}
        />
      ) : null}
      <section className="card" aria-labelledby="hours-title">
        <div className="card-header">
          <h2 className="card-title" id="hours-title">
            {t.title}
          </h2>
          <span className="caption">{availability.staffName}</span>
        </div>
        <div className="card-body" ref={list}>
          {week.map(row)}
          {error && affectedVisits(error).length === 0 ? <Callout tone="negative">{errorMessage(error, lang)}</Callout> : null}
        </div>
        <div className={`card-footer ${styles.footer}`}>
          <button
            type="button"
            className="btn"
            disabled={!edited || locked}
            onClick={() => {
              setWeek(saved);
              clearError();
            }}
          >
            {t.undo}
          </button>
          <button type="button" className="btn btn-primary" disabled={!edited || locked} aria-busy={pending} onClick={() => void save()}>
            {pending ? words.ui.working : t.save}
          </button>
        </div>
      </section>
    </>
  );
}
