import type { AffectedVisit, ApiError, ErrorCode, Lang } from '@/lib/contract';
import { copy, words } from '@/lib/copy';

/** The agreed codes, and 'network' for a request that got no answer. */
export type FailureCode = ErrorCode | 'network';
export type FailureFields = NonNullable<ApiError['error']['fields']>;

export class ApiFailure extends Error {
  readonly code: FailureCode;
  readonly fields: FailureFields;
  /** The visits that still need a choice, with has_bookings from new hours or time off. */
  readonly visits: AffectedVisit[];

  constructor(code: FailureCode, fields: FailureFields = {}, visits: AffectedVisit[] = []) {
    super(code);
    this.name = 'ApiFailure';
    this.code = code;
    this.fields = fields;
    this.visits = visits;
  }
}

type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
};

async function failureOf(response: Response): Promise<ApiFailure> {
  const body = (await response.json().catch(() => null)) as Partial<ApiError> | null;
  const code = body?.error?.code;
  if (!code || !Object.hasOwn(copy.errors, code)) return new ApiFailure('server_error');
  return new ApiFailure(code, body?.error?.fields, body?.error?.visits);
}

/**
 * Calls the application's API from the browser. T is the response type in
 * contract.ts; use void for a 204. Every failure is thrown as an ApiFailure.
 */
export async function api<T>(path: string, { method = 'GET', body, headers, signal }: Options = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      signal,
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiFailure('network');
  }
  if (!response.ok) throw await failureOf(response);
  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiFailure('server_error');
  }
}

export function failureCode(error: unknown): FailureCode {
  return error instanceof ApiFailure ? error.code : 'server_error';
}

/** The visits a refused change of hours or time off still needs a choice for. */
export function affectedVisits(error: unknown): AffectedVisit[] {
  return error instanceof ApiFailure && error.code === 'has_bookings' ? error.visits : [];
}

/** What to tell the person about a failure, in their language. */
export function errorMessage(error: unknown, lang: Lang): string {
  return words[lang].errors[failureCode(error)];
}

/** The message for each field the server refused, by the field's name in the request. */
export function fieldMessages(error: unknown, lang: Lang): Partial<Record<string, string>> {
  if (!(error instanceof ApiFailure)) return {};
  return Object.fromEntries(Object.entries(error.fields).map(([name, problem]) => [name, words[lang].fieldErrors[problem]]));
}
