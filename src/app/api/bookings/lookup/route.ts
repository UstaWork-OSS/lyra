import type { LookupBookingResponse } from '@/lib/contract';
import { findManageToken } from '@/lib/server/bookings';
import { json, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { limitAddress, limitEmail } from '@/lib/server/rate-limit';
import { normalizeCode } from '@/lib/server/tokens';

export const dynamic = 'force-dynamic';

export const POST = route(async (request) => {
  const input = new Input(await readJson(request));
  await limitAddress(request, 'lookup', { max: 10, seconds: 900 });
  const [code, email] = [input.text('code', { max: 40 }), input.email('email')];
  input.check();
  await limitEmail(email, 'lookup', { max: 10, seconds: 900 });
  return json<LookupBookingResponse>({ manageToken: await findManageToken(normalizeCode(code), email) });
});
