import { listClients } from '@/lib/server/clients';
import { json, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const GET = route(async (request) => {
  await requireAdmin();
  const input = Input.query(request);
  const [text, page] = [input.optionalText('q', { max: 100 }), input.page()];
  input.check();
  return json(await listClients(text, page));
});
