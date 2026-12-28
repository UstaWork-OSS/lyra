import { isIP } from 'node:net';
import { appUrl, trustedProxyHops } from '@/lib/env';
import { AppError, pgCode } from './errors';

const MAX_BODY_BYTES = 16 * 1024;
const NO_STORE = { 'Cache-Control': 'no-store' };

/** What Next.js hands a route whose folder is named [id]. */
export type WithId = { params: Promise<{ id: string }> };

export function json<T>(body: T, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export function noContent(): Response {
  return new Response(null, { status: 204, headers: NO_STORE });
}

/** True when a browser sent the request from one of the application's own pages. */
export function isSameOrigin(headers: Headers, applicationUrl: URL): boolean {
  const origin = headers.get('origin');
  if (!origin) return headers.get('sec-fetch-site') === 'same-origin';
  if (!URL.canParse(origin)) return false;
  const from = new URL(origin);
  if (from.protocol !== 'http:' && from.protocol !== 'https:') return false;
  if (from.origin === applicationUrl.origin) return true;
  // A page of the public address served without encryption may have been altered on the way.
  const downgraded = applicationUrl.protocol === 'https:' && from.protocol === 'http:' && from.host === applicationUrl.host;
  return !downgraded && from.host === headers.get('host')?.toLowerCase();
}

/**
 * Wraps a route handler: refuses changes sent from another site and turns
 * every failure into the agreed error body, without saying why it broke.
 */
export function route<C = unknown>(handler: (request: Request, context: C) => Promise<Response>) {
  return async (request: Request, context: C): Promise<Response> => {
    try {
      const reads = request.method === 'GET' || request.method === 'HEAD';
      if (!reads && !isSameOrigin(request.headers, appUrl())) throw new AppError('forbidden');
      return await handler(request, context);
    } catch (error) {
      if (error instanceof AppError) return json(error.body(), error.status);
      console.error('request failed', request.method, new URL(request.url).pathname, pgCode(error) ?? (error as Error)?.name);
      return json(new AppError('server_error').body(), 500);
    }
  };
}

/** Reads a JSON body and stops as soon as it grows past the limit (413). */
export async function readJson(request: Request, maxBytes = MAX_BODY_BYTES): Promise<unknown> {
  const tooLarge = () => new AppError('invalid_input', { status: 413 });
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) throw tooLarge();
  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json' || !request.body) throw new AppError('invalid_input');

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      throw tooLarge();
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new AppError('invalid_input');
  }
}

/** The eight groups of a valid IPv6 address, in lower case without leading zeros. */
function ipv6Groups(address: string): string[] {
  // URL writes every spelling the same way, but takes no zone id.
  const host = new URL(`http://[${address.split('%')[0]}]`).hostname.slice(1, -1);
  const [left, right] = host.split('::').map((part) => (part ? part.split(':') : []));
  const tail = right ?? [];
  return [...left, ...Array<string>(8 - left.length - tail.length).fill('0'), ...tail];
}

/** One name for all the addresses a single caller can pick from. */
function addressBucket(address: string): string {
  if (isIP(address) === 4) return address;
  const groups = ipv6Groups(address);
  if (groups.slice(0, 6).join(':') === '0:0:0:0:0:ffff') {
    const bytes = groups.slice(6).map((group) => parseInt(group, 16));
    return bytes.flatMap((pair) => [pair >> 8, pair & 255]).join('.');
  }
  return `${groups.slice(0, 4).join(':')}::/64`;
}

/**
 * The caller's address, for rate limits. X-Forwarded-For counts only when
 * trusted proxies are configured: each adds one entry at the end, so anything
 * further left was written by the caller. Otherwise all share one bucket.
 *
 * An IPv4 address is given as it is, also when it is written as IPv4-mapped
 * IPv6. Any other IPv6 address is given as its /64 network, since one caller
 * usually holds a whole /64 and could take a new address for every attempt.
 */
export function clientAddress(headers: Headers, hops = trustedProxyHops()): string {
  if (hops < 1) return 'shared';
  const entries = (headers.get('x-forwarded-for') ?? '').split(',').map((entry) => entry.trim());
  const address = entries[entries.length - hops] ?? '';
  return isIP(address) ? addressBucket(address) : 'shared';
}
