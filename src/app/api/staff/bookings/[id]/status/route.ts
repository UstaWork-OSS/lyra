import type { StaffBookingResponse } from '@/lib/contract';
import { json, readJson, route, type WithId } from '@/lib/server/http';
import { Input, requireId } from '@/lib/server/input';
import { updateStatus } from '@/lib/server/schedule';
import { requireUser } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

const STATUSES = ['confirmed', 'checked_in', 'completed', 'no_show', 'cancelled'] as const;

export const PATCH = route<WithId>(async (request, { params }) => {
  const user = await requireUser();
  const id = requireId((await params).id);
  const input = new Input(await readJson(request));
  const status = input.oneOf('status', STATUSES);
  input.check();
  return json<StaffBookingResponse>({ booking: await updateStatus(user, id, status) });
});
