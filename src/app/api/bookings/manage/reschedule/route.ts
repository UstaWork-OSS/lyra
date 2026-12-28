import { rescheduleBooking } from '@/lib/server/bookings';
import { json, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { managedCodeForChange } from '@/lib/server/manage-access';

export const dynamic = 'force-dynamic';

export const POST = route(async (request) => {
  const input = new Input(await readJson(request));
  const code = await managedCodeForChange(request);
  const [staffId, startsAt] = [input.idOrAny('staffId'), input.instant('startsAt')];
  input.check();
  return json(await rescheduleBooking(code, staffId, startsAt));
});
