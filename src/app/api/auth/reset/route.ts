import { after } from 'next/server';
import type { PasswordResetStatusResponse } from '@/lib/contract';
import { hasMailAccount } from '@/lib/server/email-settings';
import { AppError } from '@/lib/server/errors';
import { json, noContent, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { sendPasswordReset } from '@/lib/server/password-reset';
import { limitAddress, limitEmail } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';

export const GET = route(async () => json<PasswordResetStatusResponse>({ byEmail: await hasMailAccount() }));

export const POST = route(async (request) => {
  const input = new Input(await readJson(request));
  await limitAddress(request, 'reset', { max: 10, seconds: 900 });
  const [email, lang] = [input.email('email'), input.oneOf('lang', ['en', 'tr'] as const)];
  input.check();
  await limitEmail(email, 'reset', { max: 5, seconds: 3600 });
  if (!(await hasMailAccount())) throw new AppError('email_not_configured');
  after(() => sendPasswordReset(email, lang));
  return noContent();
});
