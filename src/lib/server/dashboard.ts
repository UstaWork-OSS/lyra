import { db } from '@/lib/db';
import type { BookingStatus, BusinessHours, DashboardResponse, LocalDate, Occupancy } from '@/lib/contract';
import { loadAvailability, type Candidate } from './availability';
import { availableMinutes, workingSpans } from './slots';
import { findStaffBookings } from './staff-bookings';
import { addDays, dayBounds, localDate, MINUTE, TIMEZONE, weekdayOf } from './time';

const TREND_DAYS = 7;

export type StatusTotal = { status: BookingStatus; visits: number; kurus: number };

/** What a day brought in, what it still should, and how many visits it holds. */
export function summarize(totals: StatusTotal[]) {
  const statusCounts: Record<BookingStatus, number> = {
    confirmed: 0,
    checked_in: 0,
    completed: 0,
    no_show: 0,
    cancelled: 0,
  };
  let [revenueKurus, expectedKurus, bookingCount] = [0, 0, 0];
  for (const { status, visits, kurus } of totals) {
    statusCounts[status] += visits;
    if (status !== 'cancelled') bookingCount += visits;
    if (status === 'completed') revenueKurus += kurus;
    if (status === 'confirmed' || status === 'checked_in') expectedKurus += kurus;
  }
  return { revenueKurus, expectedKurus, bookingCount, statusCounts };
}

/** Booked time out of working time. Visits kept outside today's shifts never push it past 100. */
export function occupancy(booked: number, available: number): Occupancy {
  const percent = available > 0 ? Math.min(100, Math.round((booked / available) * 100)) : booked > 0 ? 100 : 0;
  return { bookedMinutes: booked, availableMinutes: available, percent };
}

/** One specialist's visits and minutes on a date, by the shifts and opening hours as they are set now. */
export function staffDay(one: Candidate, hours: BusinessHours[], date: LocalDate): Occupancy & { bookingCount: number } {
  const weekday = weekdayOf(date);
  const spans = workingSpans(
    date,
    hours.find((day) => day.weekday === weekday),
    one.shifts.filter((shift) => shift.weekday === weekday),
  );
  const visits = one.visits.filter((visit) => localDate(new Date(visit.start)) === date);
  const booked = visits.reduce((total, visit) => total + (visit.end - visit.start) / MINUTE, 0);
  return { bookingCount: visits.length, ...occupancy(booked, availableMinutes(spans, one.timeOff)) };
}

export async function getDashboard(date: LocalDate): Promise<DashboardResponse> {
  const from = addDays(date, 1 - TREND_DAYS);
  const period = [dayBounds(from).start, dayBounds(date).end];
  const [totals, staff, bookings] = await Promise.all([
    db().query<StatusTotal & { date: LocalDate }>(
      `SELECT to_char(starts_at AT TIME ZONE $3, 'YYYY-MM-DD') AS date, status,
              count(*)::integer AS visits, sum(price_kurus)::float8 AS kurus
       FROM bookings WHERE starts_at >= $1 AND starts_at < $2 GROUP BY 1, 2`,
      [...period, TIMEZONE],
    ),
    db().query<{ id: string; name: string; active: boolean }>(
      `SELECT s.id, s.name, s.active FROM staff s
       WHERE s.active OR EXISTS (SELECT 1 FROM bookings b WHERE b.staff_id = s.id
                                 AND b.starts_at >= $1 AND b.starts_at < $2 AND b.status <> 'cancelled')
       ORDER BY s.created_at, s.name`,
      period,
    ),
    findStaffBookings(db(), { from: dayBounds(date).start, to: dayBounds(date).end }),
  ]);
  const staffIds = staff.rows.map((person) => person.id);
  // Only shifts, time off and visits are read from it, so no duration is asked for.
  const { hours, candidates } = await loadAvailability(db(), staffIds, 0, { from, to: date });

  const dayOf = (day: LocalDate) => {
    // Someone who has left still counts on the days they had visits.
    const specialists = staff.rows.flatMap(({ id, name, active }, index) => {
      const own = staffDay(candidates[index], hours, day);
      return active || own.bookingCount > 0 ? [{ staffId: id, name, ...own }] : [];
    });
    const sum = (key: 'bookedMinutes' | 'availableMinutes') => specialists.reduce((total, one) => total + one[key], 0);
    return {
      ...summarize(totals.rows.filter((row) => row.date === day)),
      occupancy: occupancy(sum('bookedMinutes'), sum('availableMinutes')),
      specialists,
    };
  };

  return {
    date,
    ...dayOf(date),
    trend: Array.from({ length: TREND_DAYS }, (_, index) => {
      const day = addDays(from, index);
      const { revenueKurus, bookingCount, occupancy: filled } = dayOf(day);
      return { date: day, revenueKurus, bookingCount, occupancyPercent: filled.percent };
    }),
    bookings,
  };
}
