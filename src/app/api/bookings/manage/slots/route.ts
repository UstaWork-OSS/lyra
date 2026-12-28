import { managedSlots } from '@/lib/server/bookings';
import { json, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { managedCode } from '@/lib/server/manage-access';

export const dynamic = 'force-dynamic';

export const GET = route(async (request) => {
  const code = managedCode(request);
  const input = Input.query(request);
  const [staffId, date] = [input.idOrAny('staffId'), input.date('date')];
  input.check();
  return json(await managedSlots(code, staffId, date));
});
