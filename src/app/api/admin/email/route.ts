import { deleteEmailSettings, getEmailSettings, readEmailSettings, saveEmailSettings } from '@/lib/server/email-settings';
import { json, noContent, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { requireAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireAdmin();
  return json(await getEmailSettings());
});

export const PUT = route(async (request) => {
  const admin = await requireAdmin();
  return json(await saveEmailSettings(admin, readEmailSettings(new Input(await readJson(request)))));
});

export const DELETE = route(async () => {
  await deleteEmailSettings(await requireAdmin());
  return noContent();
});
