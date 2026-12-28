import { staffTarget } from '@/lib/server/access';
import { CHOICES_BODY_BYTES, readChoices } from '@/lib/server/affected-visits';
import { json, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { requireUser } from '@/lib/server/session';
import { getStaffAvailability, readWeek, replaceWorkHours } from '@/lib/server/staff-time';

export const dynamic = 'force-dynamic';

export const GET = route(async (request) => {
  const user = await requireUser();
  const input = Input.query(request);
  const staffId = input.optionalId('staffId');
  input.check();
  return json(await getStaffAvailability(staffTarget(user, staffId)));
});

export const PUT = route(async (request) => {
  const user = await requireUser();
  const input = new Input(await readJson(request, CHOICES_BODY_BYTES));
  const [staffId, week] = [input.optionalId('staffId'), readWeek(input)];
  const choices = readChoices(input, ['keep', 'reassign', 'cancel']);
  input.check();
  return json(await replaceWorkHours(user, staffTarget(user, staffId), week, choices));
});
