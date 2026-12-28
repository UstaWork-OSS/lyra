import { inviteStaff, revokeInvite } from '@/lib/server/accounts';
import { json, noContent, readJson, route, type WithId } from '@/lib/server/http';
import { Input, requireId } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const POST = route<WithId>(async (request, { params }) => {
  const admin = await requireAdmin();
  const staffId = requireId((await params).id);
  const input = new Input(await readJson(request));
  const [email, role] = [input.email('email'), input.oneOf('role', ['staff', 'admin'] as const)];
  input.check();
  return json(await inviteStaff(admin, staffId, email, role), 201);
});

export const DELETE = route<WithId>(async (_request, { params }) => {
  const admin = await requireAdmin();
  await revokeInvite(admin, requireId((await params).id));
  return noContent();
});
