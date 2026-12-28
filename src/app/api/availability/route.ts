import { availableSlots } from '@/lib/server/availability';
import { json, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';

export const dynamic = 'force-dynamic';

export const GET = route(async (request) => {
  const input = Input.query(request);
  const [serviceId, staffId, date] = [input.id('serviceId'), input.idOrAny('staffId'), input.date('date')];
  input.check();
  return json(await availableSlots(serviceId, staffId, date));
});
