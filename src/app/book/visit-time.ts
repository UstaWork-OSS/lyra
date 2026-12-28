import type { Instant, Lang } from '@/lib/contract';
import { formatDate, localTime } from '@/lib/format';

/** The day and time of a visit, in the studio's zone: 'Monday 28 December 2026, 14:30'. */
export function visitTime(startsAt: Instant, lang: Lang): string {
  return `${formatDate(startsAt, lang)}, ${localTime(startsAt)}`;
}
