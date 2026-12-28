import type { StaffMemberResponse } from '@/lib/contract';
import { json, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';
import { createStaff, listStaff, readStaff } from '@/lib/server/staff';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireAdmin();
  return json(await listStaff());
});

export const POST = route(async (request) => {
  const admin = await requireAdmin();
  const staff = readStaff(new Input(await readJson(request)));
  return json<StaffMemberResponse>({ staff: await createStaff(admin, staff) }, 201);
});
