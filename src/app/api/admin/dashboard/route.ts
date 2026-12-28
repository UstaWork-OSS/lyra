import { getDashboard } from '@/lib/server/dashboard';
import { json, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';
import { localDate } from '@/lib/server/time';

export const dynamic = 'force-dynamic';

export const GET = route(async (request) => {
  await requireAdmin();
  const input = Input.query(request);
  const date = input.has('date') ? input.date('date') : localDate(new Date());
  input.check();
  return json(await getDashboard(date));
});
