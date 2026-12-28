import type { StaffMemberResponse } from '@/lib/contract';
import { json, readJson, route, type WithId } from '@/lib/server/http';
import { Input, requireId } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';
import { updateRole } from '@/lib/server/staff';

export const dynamic = 'force-dynamic';

export const PATCH = route<WithId>(async (request, { params }) => {
  const admin = await requireAdmin();
  const id = requireId((await params).id);
  const input = new Input(await readJson(request));
  const role = input.oneOf('role', ['staff', 'admin'] as const);
  input.check();
  return json<StaffMemberResponse>({ staff: await updateRole(admin, id, role) });
});
