'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useLang } from '@/components/LangProvider';
import { useStudio } from '@/components/StudioProvider';
import { bookingHref } from '@/lib/booking-link';
import type { AvailableDaysResponse, SlotsResponse } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { addDays, formatLocalDate, hoursLines, weekdayOf } from '@/lib/format';
import { useApi } from '@/lib/use-api';

const WEEK = [0, 1, 2, 3, 4, 5, 6];
const SHOWN_TIMES = 8;

/** The hero's card: the coming week and its first free times for the first service. */
export function QuickTimes() {
  const { lang, words } = useLang();
  const t = words.home;
  const studio = useStudio();
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  const [chosenStart, setChosenStart] = useState<string | null>(null);

  const today = studio.data?.today;
  const service = studio.data?.services[0];
  const query = service ? { serviceId: service.id, staffId: 'any' } : null;
  const days = useApi<AvailableDaysResponse>(
    query && today ? `/api/availability/days?${new URLSearchParams({ ...query, from: today, to: addDays(today, 6) })}` : null,
  );
  const free = days.data?.days ?? [];
  const day = chosenDay && free.includes(chosenDay) ? chosenDay : free[0];
  const slots = useApi<SlotsResponse>(query && day ? `/api/availability?${new URLSearchParams({ ...query, date: day })}` : null);
  const shown = slots.data?.slots.slice(0, SHOWN_TIMES) ?? [];
  const start = shown.find((slot) => slot.startsAt === chosenStart)?.startsAt;

  const todayHours = today ? studio.data?.hours.find((h) => h.weekday === weekdayOf(today)) : undefined;
  const openHours = studio.data ? hoursLines(studio.data.hours, lang, t.closed).filter((line) => !line.closed) : [];
  const failed = [studio, days, slots].find((part) => part.status === 'error');

  function times() {
    if (failed) {
      return (
        <div className="spread" role="alert">
          <p className="small muted">{t.timesFailed}</p>
          <button type="button" className="btn btn-sm" onClick={failed.reload}>
            {words.error.retry}
          </button>
        </div>
      );
    }
    if (studio.status === 'ready' && !service) return <p className="small muted">{t.timesClosed}</p>;
    if (days.status === 'ready' && (!day || (slots.status === 'ready' && shown.length === 0))) {
      return <p className="small muted">{t.timesNone}</p>;
    }
    if (slots.status !== 'ready') {
      return (
        <p className="small muted" role="status">
          {t.timesLoading}
        </p>
      );
    }
    return (
      <div className="slots" role="group" aria-label={t.times}>
        {shown.map((slot) => (
          <button
            key={slot.startsAt}
            type="button"
            className="slot"
            aria-pressed={slot.startsAt === start}
            onClick={() => setChosenStart(slot.startsAt)}
          >
            {slot.time}
          </button>
        ))}
      </div>
    );
  }

  return (
    <section className="hero-card" aria-labelledby="home-times-title">
      <div className="spread">
        <h2 id="home-times-title" className="title-lg">
          {t.pickDay}
        </h2>
        {todayHours ? (
          <span className={`badge ${todayHours.closed ? '' : 'badge-positive'}`}>{todayHours.closed ? t.closedToday : t.openToday}</span>
        ) : null}
      </div>
      {today ? (
        <div className="cal-grid" role="group" aria-label={t.week}>
          {WEEK.map((offset) => {
            const date = addDays(today, offset);
            return (
              <button
                key={date}
                type="button"
                className="cal-day"
                disabled={!free.includes(date)}
                aria-pressed={date === day}
                aria-label={formatLocalDate(date, lang)}
                onClick={() => setChosenDay(date)}
              >
                <small>{formatLocalDate(date, lang, { weekday: 'short' })}</small>
                {formatLocalDate(date, lang, { day: 'numeric' })}
              </button>
            );
          })}
        </div>
      ) : studio.status === 'loading' ? (
        <div className="cal-grid" aria-hidden="true">
          {WEEK.map((offset) => (
            <div key={offset} className="skeleton skeleton-day" />
          ))}
        </div>
      ) : null}
      {studio.data && openHours.length > 0 ? (
        <p className="small muted">
          {fill(t.dayNote, { hours: openHours.map((line) => line.text).join(', '), notice: studio.data.rules.minNoticeHours })}
        </p>
      ) : null}
      {service && shown.length > 0 ? (
        <p className="small">
          {fill(t.timesFor, { service: service.name[lang], duration: fill(words.duration, { minutes: service.durationMinutes }) })}
        </p>
      ) : null}
      {times()}
      <Link className="btn btn-primary btn-block" href={start ? bookingHref(service?.id, start) : '/book'}>
        {t.continue}
      </Link>
    </section>
  );
}
