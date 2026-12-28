import { AppError } from './errors';
import { limitAddress } from './rate-limit';
import { readManageToken } from './tokens';

/** The booking a request may act on. The token is read from this header only, never from the address. */
export function managedCode(request: Request): string {
  const code = readManageToken(request.headers.get('x-booking-token'));
  if (!code) throw new AppError('not_found');
  return code;
}

export async function managedCodeForChange(request: Request): Promise<string> {
  await limitAddress(request, 'manage', { max: 30, seconds: 3600 });
  return managedCode(request);
}
