import { sendTestEmail } from '@/lib/server/email-settings';
import { json, route } from '@/lib/server/http';
import { limitEmail } from '@/lib/server/rate-limit';
import { requireAdmin } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const POST = route(async () => {
  const admin = await requireAdmin();
  await limitEmail(admin.email, 'email-test', { max: 10, seconds: 900 });
  return json(await sendTestEmail(admin));
});
