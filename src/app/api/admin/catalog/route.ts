import { getCatalog } from '@/lib/server/catalog';
import { json, route } from '@/lib/server/http';
import { requireAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireAdmin();
  return json(await getCatalog());
});
