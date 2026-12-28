import type { ServiceResponse } from '@/lib/contract';
import { readService, updateService } from '@/lib/server/catalog';
import { json, readJson, route, type WithId } from '@/lib/server/http';
import { Input, requireId } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const PATCH = route<WithId>(async (request, { params }) => {
  const admin = await requireAdmin();
  const id = requireId((await params).id);
  const service = readService(new Input(await readJson(request)));
  return json<ServiceResponse>({ service: await updateService(admin, id, service) });
});
