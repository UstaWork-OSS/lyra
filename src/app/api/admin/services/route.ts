import type { ServiceResponse } from '@/lib/contract';
import { createService, readService } from '@/lib/server/catalog';
import { json, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const POST = route(async (request) => {
  const admin = await requireAdmin();
  const service = readService(new Input(await readJson(request)));
  return json<ServiceResponse>({ service: await createService(admin, service) }, 201);
});
