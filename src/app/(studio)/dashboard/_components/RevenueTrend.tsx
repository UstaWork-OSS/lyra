'use client';

import { useLang } from '@/components/LangProvider';
import type { DashboardResponse, Lang } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { formatLocalDate, formatMoney } from '@/lib/format';
import { dashboardWords } from '../copy';
import styles from '../dashboard.module.css';

/** Short enough to stand above a bar on a phone: ₺12.5K. The full amount is in the bar's text. */
function shortMoney(kurus: number, lang: Lang): string {
  return `₺${new Intl.NumberFormat(lang, { notation: 'compact', maximumFractionDigits: 1 }).format(kurus / 100)}`;
}

type Props = Pick<DashboardResponse, 'date' | 'trend'> & { isToday: boolean };

export function RevenueTrend({ date, trend, isToday }: Props) {
  const { lang } = useLang();
  const t = dashboardWords[lang];
  const highest = Math.max(1, ...trend.map((day) => day.revenueKurus));
  return (
    <section className="card" aria-labelledby="dashboard-trend">
      <div className={`spread ${styles.cardHead}`}>
        <h2 className="card-title" id="dashboard-trend">
          {isToday ? t.trendToday : t.trend}
        </h2>
        <span className="caption">{t.trendNote}</span>
      </div>
      <ul className={`bars ${styles.bars}`}>
        {trend.map((day) => {
          const text = fill(t.trendDay, {
            date: formatLocalDate(day.date, lang),
            revenue: formatMoney(day.revenueKurus, lang),
            count: day.bookingCount,
            percent: fill(t.percent, { value: Math.round(day.occupancyPercent) }),
          });
          return (
            <li key={day.date} className="bar-col" title={text}>
              <span className="visually-hidden">{text}</span>
              <span className={styles.barValue} aria-hidden="true">
                {shortMoney(day.revenueKurus, lang)}
              </span>
              <span
                className={`bar${day.date === date ? ' hi' : ''}`}
                style={{ height: `${(day.revenueKurus / highest) * 75}%` }}
                aria-hidden="true"
              />
              <span className="bar-lbl" aria-hidden="true">
                {formatLocalDate(day.date, lang, { weekday: 'short' })}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
