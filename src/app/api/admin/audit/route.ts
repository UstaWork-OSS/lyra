import { listAudit } from '@/lib/server/audit';
import { json, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const GET = route(async (request) => {
  await requireAdmin();
  const input = Input.query(request);
  const page = input.page();
  input.check();
  return json(await listAudit(page));
});
