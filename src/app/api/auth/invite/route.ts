import type { SessionResponse } from '@/lib/contract';
import { acceptInvite } from '@/lib/server/accounts';
import { json, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { limitAddress } from '@/lib/server/rate-limit';
import { setSessionCookie } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const POST = route(async (request) => {
  const input = new Input(await readJson(request));
  await limitAddress(request, 'invite', { max: 10, seconds: 900 });
  const [inviteToken, password] = [input.text('token', { max: 100 }), input.password('password', 10)];
  input.check();
  const { user, token } = await acceptInvite(inviteToken, password);
  await setSessionCookie(token);
  return json<SessionResponse>({ user });
});
