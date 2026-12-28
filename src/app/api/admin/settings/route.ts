import { json, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';
import { getSettings, readSettings, saveSettings } from '@/lib/server/settings';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireAdmin();
  return json(await getSettings());
});

export const PUT = route(async (request) => {
  const admin = await requireAdmin();
  return json(await saveSettings(admin, readSettings(new Input(await readJson(request)))));
});
