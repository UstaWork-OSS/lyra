import { eraseClient, getClient, updateClient } from '@/lib/server/clients';
import { json, noContent, readJson, route, type WithId } from '@/lib/server/http';
import { Input, requireId } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const GET = route<WithId>(async (_request, { params }) => {
  await requireAdmin();
  return json(await getClient(requireId((await params).id)));
});

export const PATCH = route<WithId>(async (request, { params }) => {
  const admin = await requireAdmin();
  const id = requireId((await params).id);
  const input = new Input(await readJson(request));
  const client = {
    name: input.text('name', { max: 80, min: 2 }),
    email: input.email('email'),
    phone: input.phone('phone'),
  };
  input.check();
  return json(await updateClient(admin, id, client));
});

export const DELETE = route<WithId>(async (_request, { params }) => {
  const admin = await requireAdmin();
  await eraseClient(admin, requireId((await params).id));
  return noContent();
});
