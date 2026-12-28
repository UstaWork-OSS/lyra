import type { StaffMemberResponse } from '@/lib/contract';
import { json, readJson, route, type WithId } from '@/lib/server/http';
import { Input, requireId } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';
import { readStaff, updateStaff } from '@/lib/server/staff';

export const dynamic = 'force-dynamic';

export const PATCH = route<WithId>(async (request, { params }) => {
  const admin = await requireAdmin();
  const id = requireId((await params).id);
  const staff = readStaff(new Input(await readJson(request)));
  return json<StaffMemberResponse>({ staff: await updateStaff(admin, id, staff) });
});
