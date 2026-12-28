import type { SessionResponse, SetupStatusResponse } from '@/lib/contract';
import { createFirstAdmin, isSetupNeeded } from '@/lib/server/accounts';
import { json, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { limitAddress } from '@/lib/server/rate-limit';
import { setSessionCookie } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const GET = route(async () => json<SetupStatusResponse>({ setupNeeded: await isSetupNeeded() }));

export const POST = route(async (request) => {
  const input = new Input(await readJson(request));
  await limitAddress(request, 'setup', { max: 10, seconds: 900 });
  const [name, email] = [input.text('name', { max: 80, min: 2 }), input.email('email')];
  const password = input.password('password', 10);
  input.check();
  const { user, token } = await createFirstAdmin(name, email, password);
  await setSessionCookie(token);
  return json<SessionResponse>({ user }, 201);
});
