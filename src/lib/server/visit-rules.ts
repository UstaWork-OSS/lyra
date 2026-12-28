import type { BookingStatus } from '@/lib/contract';
import { HOUR } from './time';

const NEXT: Record<BookingStatus, readonly BookingStatus[]> = {
  confirmed: ['checked_in', 'completed', 'no_show', 'cancelled'],
  checked_in: ['confirmed', 'completed', 'cancelled'],
  completed: ['checked_in'],
  no_show: ['confirmed'],
  cancelled: [],
};

/** The statuses a visit can move to now. Its outcome is known only once it has started. */
export function allowedStatuses(status: BookingStatus, startsAt: Date, now: Date): BookingStatus[] {
  const started = startsAt.getTime() <= now.getTime();
  return NEXT[status].filter((next) => started || (next !== 'completed' && next !== 'no_show'));
}

/** The last moment a client may move or cancel their visit. */
export function changeUntil(startsAt: Date, cutoffHours: number): Date {
  return new Date(startsAt.getTime() - cutoffHours * HOUR);
}

/** A client can change a confirmed visit up to the cutoff, and never once it has started. */
export function canClientChange(status: BookingStatus, startsAt: Date, cutoffHours: number, now: Date): boolean {
  return status === 'confirmed' && now < startsAt && now <= changeUntil(startsAt, cutoffHours);
}
