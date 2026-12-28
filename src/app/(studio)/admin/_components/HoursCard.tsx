'use client';

import { useLang } from '@/components/LangProvider';
import type { BusinessHours, LocalTime } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { weekdayName } from '@/lib/format';
import styles from '../admin.module.css';
import { adminWords } from '../copy';
import { closesTooEarly } from '../form-values';

const QUARTERS: LocalTime[] = Array.from(
  { length: 96 },
  (_, index) => `${String(Math.floor(index / 4)).padStart(2, '0')}:${String((index % 4) * 15).padStart(2, '0')}`,
);

type Props = {
  hours: BusinessHours[];
  onChange: (hours: BusinessHours[]) => void;
  /** Shows which days close before they open. */
  checked: boolean;
  error?: string;
};

/** The studio's opening hours, one row for each day of the week. */
export function HoursCard({ hours, onChange, checked, error }: Props) {
  const { lang } = useLang();
  const t = adminWords[lang].settings;

  function change(changed: BusinessHours) {
    onChange(hours.map((day) => (day.weekday === changed.weekday ? changed : day)));
  }

  function timeSelect(day: BusinessHours, edge: 'open' | 'close', wrong: boolean) {
    const value = day[edge] ?? '';
    const times = QUARTERS.includes(value) ? QUARTERS : [value, ...QUARTERS];
    return (
      <select
        className="select"
        aria-label={fill(edge === 'open' ? t.opensAt : t.closesAt, { day: weekdayName(day.weekday, lang) })}
        aria-invalid={wrong || undefined}
        aria-describedby={wrong ? `admin-hours-${day.weekday}` : undefined}
        value={value}
        onChange={(event) => change({ ...day, [edge]: event.target.value })}
      >
        {times.map((time) => (
          <option key={time} value={time}>
            {time}
          </option>
        ))}
      </select>
    );
  }

  return (
    <section className="card" aria-labelledby="admin-hours">
      <div className="card-header">
        <h2 className="card-title" id="admin-hours">
          {t.hours}
        </h2>
      </div>
      <div className="card-body stack stack-3">
        {hours.map((day) => {
          const wrong = checked && closesTooEarly(day);
          return (
            <div key={day.weekday} className={styles.day}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={!day.closed}
                  onChange={(event) =>
                    change({ ...day, closed: !event.target.checked, open: day.open ?? '09:00', close: day.close ?? '20:00' })
                  }
                />
                <span>{weekdayName(day.weekday, lang)}</span>
              </label>
              {day.closed ? (
                <span className="muted">{t.closed}</span>
              ) : (
                <div className={styles.times}>
                  {timeSelect(day, 'open', false)}
                  <span aria-hidden="true">–</span>
                  {timeSelect(day, 'close', wrong)}
                </div>
              )}
              {wrong ? (
                <p className={`field-error ${styles.dayError}`} id={`admin-hours-${day.weekday}`}>
                  {t.closesTooEarly}
                </p>
              ) : null}
            </div>
          );
        })}
        {error ? <p className="field-error">{error}</p> : null}
        <p className="hint">{t.hoursNote}</p>
      </div>
    </section>
  );
}
