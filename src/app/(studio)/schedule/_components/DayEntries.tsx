'use client';

import { useLang } from '@/components/LangProvider';
import { StatusBadge } from '@/components/StatusBadge';
import type { LocalDate, ScheduleResponse } from '@/lib/contract';
import { localTime } from '@/lib/format';
import { scheduleWords } from '../copy';
import { dayEntries, timeOffOn } from '../schedule-view';
import styles from '../schedule.module.css';

type Props = { schedule: ScheduleResponse; day: LocalDate; onOpen: (visitId: string) => void };

/** One day's time off and visits. A visit opens its details. */
export function DayEntries({ schedule, day, onOpen }: Props) {
  const { lang } = useLang();
  const t = scheduleWords[lang];
  const { visits, timeOff } = dayEntries(schedule, day);
  return (
    <ul className={styles.list}>
      {timeOff.map((off) => {
        const part = timeOffOn(off, day);
        const person = schedule.specialists.find(({ id }) => id === off.staffId)?.name;
        return (
          <li key={off.id} className={`${styles.visit} ${styles.off}`}>
            <span className={styles.time}>{part ? `${part.start}–${part.end}` : t.allDay}</span>
            <span>
              <span className={styles.name}>{person ?? t.timeOff}</span>
              {off.reason ? <span className="cell-sub">{off.reason}</span> : null}
            </span>
            <span className="badge">{t.timeOff}</span>
          </li>
        );
      })}
      {visits.map((visit) => (
        <li key={visit.id}>
          <button type="button" className={styles.visit} aria-haspopup="dialog" onClick={() => onOpen(visit.id)}>
            <span className={styles.time}>
              {localTime(visit.startsAt)}–{localTime(visit.endsAt)}
            </span>
            <span>
              <span className={styles.name}>{visit.clientName}</span>
              <span className="cell-sub">
                {visit.serviceName[lang]} · {visit.staffName}
              </span>
            </span>
            <StatusBadge status={visit.status} />
          </button>
        </li>
      ))}
    </ul>
  );
}
