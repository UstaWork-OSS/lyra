import { availableDays } from '@/lib/server/availability';
import { json, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { daysBetween } from '@/lib/server/time';

export const dynamic = 'force-dynamic';

const MAX_DAYS = 62;

export const GET = route(async (request) => {
  const input = Input.query(request);
  const [serviceId, staffId] = [input.id('serviceId'), input.idOrAny('staffId')];
  const [from, to] = [input.date('from'), input.date('to')];
  if (from && to) {
    const days = daysBetween(from, to) + 1;
    if (days < 1 || days > MAX_DAYS) input.fail('to', 'invalid');
  }
  input.check();
  return json(await availableDays(serviceId, staffId, from, to));
});
