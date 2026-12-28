import type { AffectedVisit, Lang, StaffBooking, VisitChoice } from '@/lib/contract';
import { formatDate, localTime } from '@/lib/format';

/** 'Mon, 28 Dec, 10:00–11:00' */
export function visitWhen({ startsAt, endsAt }: StaffBooking, lang: Lang): string {
  const day = formatDate(startsAt, lang, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day}, ${localTime(startsAt)}–${localTime(endsAt)}`;
}

/** How giving a visit to a colleague is written in the list of choices; the others are 'keep' and 'cancel'. */
export const colleagueValue = (staffId: string) => `to:${staffId}`;

/** What was picked for a visit. Null without a pick, or once the picked colleague is not free any more. */
export function choiceOf({ booking, specialists }: AffectedVisit, picked: string | undefined): VisitChoice | null {
  const bookingId = booking.id;
  if (picked === 'keep' || picked === 'cancel') return { bookingId, action: picked };
  const colleague = specialists.find(({ id }) => colleagueValue(id) === picked);
  return colleague ? { bookingId, action: 'reassign', staffId: colleague.id } : null;
}

/**
 * The visits on screen after the server asked again. It names only those still
 * without a possible choice, so the others stay, with what was picked for them.
 */
export function withAsked(shown: AffectedVisit[], asked: AffectedVisit[]): AffectedVisit[] {
  const ids = new Set(asked.map(({ booking }) => booking.id));
  return [...shown.filter(({ booking }) => !ids.has(booking.id)), ...asked].sort(
    (a, b) => Date.parse(a.booking.startsAt) - Date.parse(b.booking.startsAt),
  );
}
