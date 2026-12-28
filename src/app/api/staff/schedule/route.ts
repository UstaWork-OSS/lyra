import { json, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { getSchedule } from '@/lib/server/schedule';
import { requireUser } from '@/lib/server/session';
import { daysBetween } from '@/lib/server/time';

export const dynamic = 'force-dynamic';

const MAX_DAYS = 31;

export const GET = route(async (request) => {
  const user = await requireUser();
  const input = Input.query(request);
  const [from, to, staffId] = [input.date('from'), input.date('to'), input.optionalId('staffId')];
  if (from && to) {
    const days = daysBetween(from, to) + 1;
    if (days < 1 || days > MAX_DAYS) input.fail('to', 'invalid');
  }
  input.check();
  return json(await getSchedule(user, staffId, from, to));
});
