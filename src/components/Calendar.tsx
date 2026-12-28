'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useLang } from '@/components/LangProvider';
import type { LocalDate, Weekday } from '@/lib/contract';
import { addDays, formatLocalDate, weekdayName, weekdayOf } from '@/lib/format';

type Props = {
  label: string;
  value: LocalDate | null;
  onChange: (date: LocalDate) => void;
  /** The first and last day that can be chosen. */
  min: LocalDate;
  max: LocalDate;
  /** Only these days can be chosen; null while they are loading. Left out, every day can. */
  days?: LocalDate[] | null;
};

const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** 'YYYY-MM', some months later or earlier. */
function addMonths(month: string, count: number): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7);
}

function daysOf(month: string): LocalDate[] {
  const first = `${month}-01`;
  return Array.from({ length: 31 }, (_, index) => addDays(first, index)).filter((date) => date.startsWith(month));
}

/** One month of days to choose from. The arrow keys go to the next day that can be chosen, also across months. */
export function Calendar({ label, value, onChange, min, max, days }: Props) {
  const { lang, words } = useLang();
  const grid = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);
  const [cursor, setCursor] = useState<LocalDate | null>(null);

  const month = chosenMonth ?? (value ?? days?.[0] ?? min).slice(0, 7);
  const dates = daysOf(month);
  const enabled = (date: LocalDate) => date >= min && date <= max && (days === undefined || (days?.includes(date) ?? false));
  const tabStop = [cursor, value].find((date) => date && dates.includes(date) && enabled(date)) ?? dates.find(enabled);

  useEffect(() => {
    if (!moveFocus.current || !cursor) return;
    moveFocus.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-date="${cursor}"]`)?.focus();
  }, [cursor, month]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, from: LocalDate) {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    let next = addDays(from, step);
    while (next >= min && next <= max && !enabled(next)) next = addDays(next, step);
    if (!enabled(next)) return;
    moveFocus.current = true;
    setCursor(next);
    setChosenMonth(next.slice(0, 7));
  }

  return (
    <div className="stack stack-3" role="group" aria-label={label} aria-busy={days === null}>
      <div className="spread">
        <button
          type="button"
          className="btn btn-icon"
          aria-label={words.ui.previousMonth}
          disabled={month <= min.slice(0, 7)}
          onClick={() => setChosenMonth(addMonths(month, -1))}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="m10 4-4 4 4 4" />
          </svg>
        </button>
        <p className="cal-title" aria-live="polite">
          {formatLocalDate(`${month}-01`, lang, { month: 'long', year: 'numeric' })}
        </p>
        <button
          type="button"
          className="btn btn-icon"
          aria-label={words.ui.nextMonth}
          disabled={month >= max.slice(0, 7)}
          onClick={() => setChosenMonth(addMonths(month, 1))}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="m6 4 4 4-4 4" />
          </svg>
        </button>
      </div>
      <div className="cal-grid" ref={grid}>
        {WEEKDAYS.map((weekday) => (
          <span key={weekday} className="caption" aria-hidden="true">
            {weekdayName(weekday, lang, 'short')}
          </span>
        ))}
        {dates.map((date, index) => (
          <button
            key={date}
            type="button"
            className="cal-day"
            data-date={date}
            style={index === 0 ? { gridColumnStart: weekdayOf(date) } : undefined}
            disabled={!enabled(date)}
            tabIndex={date === tabStop ? 0 : -1}
            aria-pressed={date === value}
            aria-label={formatLocalDate(date, lang)}
            onKeyDown={(event) => onKeyDown(event, date)}
            onClick={() => {
              setCursor(date);
              onChange(date);
            }}
          >
            {index + 1}
          </button>
        ))}
      </div>
    </div>
  );
}
