'use client';

import Link from 'next/link';
import { DataTable, type Column } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { useLang } from '@/components/LangProvider';
import { StatusBadge } from '@/components/StatusBadge';
import type { DashboardResponse, Lang, Occupancy, StaffBooking } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { formatMoney, localTime } from '@/lib/format';
import { dashboardWords } from '../copy';
import styles from '../dashboard.module.css';
import { RevenueTrend } from './RevenueTrend';

/** The booked and available hours, with one decimal at most. */
function hoursOf({ bookedMinutes, availableMinutes }: Occupancy, lang: Lang) {
  const hours = (minutes: number) => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(minutes / 60);
  return { booked: hours(bookedMinutes), available: hours(availableMinutes) };
}

function Meter({ percent }: { percent: number }) {
  return (
    <div className="meter" aria-hidden="true">
      <span style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
    </div>
  );
}

/** The chosen day in figures, with the week that ends on it, its visits and its specialists. */
export function DayOverview({ data, isToday }: { data: DashboardResponse; isToday: boolean }) {
  const { lang } = useLang();
  const t = dashboardWords[lang];
  const headings = isToday
    ? { occupancy: t.occupancyToday, visits: t.visitsToday, specialists: t.specialistsToday }
    : { occupancy: t.occupancy, visits: t.visits, specialists: t.specialists };
  const percent = (value: number) => fill(t.percent, { value: Math.round(value) });
  const occupancyNote = data.occupancy.availableMinutes > 0 ? fill(t.occupancyNote, hoursOf(data.occupancy, lang)) : t.occupancyNone;
  const { completed, no_show: noShow, cancelled } = data.statusCounts;
  const figures = [
    { label: t.revenue, value: formatMoney(data.revenueKurus, lang), note: t.revenueNote },
    { label: t.expected, value: formatMoney(data.expectedKurus, lang), note: t.expectedNote },
    { label: t.bookings, value: String(data.bookingCount), note: fill(t.bookingsNote, { completed, noShow, cancelled }) },
    { label: t.occupancy, value: percent(data.occupancy.percent), note: occupancyNote },
  ];
  const visits = [...data.bookings].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const columns: Column<StaffBooking>[] = [
    { id: 'time', header: t.time, cell: (visit) => <span className="num">{`${localTime(visit.startsAt)}–${localTime(visit.endsAt)}`}</span> },
    { id: 'client', header: t.client, cell: (visit) => <span className="cell-primary">{visit.clientName}</span> },
    { id: 'service', header: t.service, cell: (visit) => visit.serviceName[lang] },
    { id: 'specialist', header: t.specialist, cell: (visit) => visit.staffName },
    { id: 'price', header: t.price, numeric: true, cell: (visit) => formatMoney(visit.priceKurus, lang) },
    { id: 'status', header: t.status, cell: (visit) => <StatusBadge status={visit.status} /> },
  ];

  return (
    <div className={styles.layout}>
      <div className="stack">
        <section className="kpi-grid" aria-label={t.figures}>
          {figures.map(({ label, value, note }) => (
            <div key={label} className="kpi">
              <span className="kpi-label">{label}</span>
              <span className="kpi-value">{value}</span>
              <span className="kpi-sub">{note}</span>
            </div>
          ))}
        </section>
        <div className="charts-row">
          <RevenueTrend date={data.date} trend={data.trend} isToday={isToday} />
          <section className="card" aria-labelledby="dashboard-occupancy">
            <h2 className="card-title" id="dashboard-occupancy">
              {headings.occupancy}
            </h2>
            <div className={styles.gauge}>
              <p className={styles.gaugeNumber}>{percent(data.occupancy.percent)}</p>
              <Meter percent={data.occupancy.percent} />
              <p className="small muted">{occupancyNote}</p>
            </div>
          </section>
        </div>
        <section className="card" aria-labelledby="dashboard-visits">
          <div className="card-header">
            <h2 className="card-title" id="dashboard-visits">
              {headings.visits}
            </h2>
            <Link className="btn btn-primary btn-sm" href="/schedule">
              {t.viewSchedule}
            </Link>
          </div>
          {visits.length > 0 ? (
            <DataTable caption={headings.visits} columns={columns} rows={visits} rowKey={(visit) => visit.id} />
          ) : (
            <div className="card-body">
              <EmptyState title={t.visitsEmpty} body={t.visitsEmptyBody} />
            </div>
          )}
        </section>
      </div>
      <section className="card" aria-labelledby="dashboard-specialists">
        <h2 className={`card-title ${styles.cardHead}`} id="dashboard-specialists">
          {headings.specialists}
        </h2>
        {data.specialists.length > 0 ? (
          <ul className={`stack stack-3 ${styles.people}`}>
            {data.specialists.map((person) => (
              <li key={person.staffId} className={styles.person}>
                <div className="spread">
                  <strong>{person.name}</strong>
                  <span className="num">{percent(person.percent)}</span>
                </div>
                <Meter percent={person.percent} />
                <span className="caption">{fill(t.specialistNote, { count: person.bookingCount, ...hoursOf(person, lang) })}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">{t.specialistsEmpty}</p>
        )}
      </section>
    </div>
  );
}
