import type { SessionResponse } from '@/lib/contract';
import { signIn } from '@/lib/server/accounts';
import { json, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { clearEmailLimit, limitAddress, limitEmail } from '@/lib/server/rate-limit';
import { setSessionCookie } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export const POST = route(async (request) => {
  const input = new Input(await readJson(request));
  await limitAddress(request, 'signin', { max: 30, seconds: 900 });
  const [email, password] = [input.email('email'), input.password('password')];
  input.check();
  await limitEmail(email, 'signin', { max: 10, seconds: 900 });
  const { user, token } = await signIn(email, password);
  await clearEmailLimit(email, 'signin');
  await setSessionCookie(token);
  return json<SessionResponse>({ user });
});
