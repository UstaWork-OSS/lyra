import type { TimeOffResponse } from '@/lib/contract';
import { staffTarget } from '@/lib/server/access';
import { CHOICES_BODY_BYTES, readChoices } from '@/lib/server/affected-visits';
import { json, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { requireUser } from '@/lib/server/session';
import { createTimeOff, readTimeOff } from '@/lib/server/staff-time';

export const dynamic = 'force-dynamic';

export const POST = route(async (request) => {
  const user = await requireUser();
  const input = new Input(await readJson(request, CHOICES_BODY_BYTES));
  const staffId = input.optionalId('staffId');
  const choices = readChoices(input, ['reassign', 'cancel']);
  const wanted = readTimeOff(input, new Date());
  const timeOff = await createTimeOff(user, staffTarget(user, staffId), wanted, choices);
  return json<TimeOffResponse>({ timeOff }, 201);
});
