import { noContent, route } from '@/lib/server/http';
import { closeSession } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const POST = route(async () => {
  await closeSession();
  return noContent();
});
