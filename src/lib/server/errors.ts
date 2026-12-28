import type { AffectedVisit, ApiError, ErrorCode } from '@/lib/contract';

const STATUS: Record<ErrorCode, number> = {
  invalid_input: 400,
  unauthenticated: 401,
  invalid_credentials: 401,
  forbidden: 403,
  not_found: 404,
  slot_taken: 409,
  slot_unavailable: 409,
  cutoff_passed: 409,
  invalid_transition: 409,
  has_bookings: 409,
  in_use: 409,
  email_in_use: 409,
  last_admin: 409,
  setup_done: 409,
  email_not_configured: 409,
  email_failed: 502,
  rate_limited: 429,
  server_error: 500,
};

export type FieldErrors = NonNullable<ApiError['error']['fields']>;

/** A failure the person can be told about. Anything else is a server_error. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fields?: FieldErrors;
  readonly visits?: AffectedVisit[];

  constructor(code: ErrorCode, options: { fields?: FieldErrors; visits?: AffectedVisit[]; status?: number } = {}) {
    super(code);
    this.name = 'AppError';
    this.code = code;
    this.status = options.status ?? STATUS[code];
    this.fields = options.fields;
    this.visits = options.visits;
  }

  body(): ApiError {
    const { code, fields, visits } = this;
    return { error: { code, ...(fields && { fields }), ...(visits && { visits }) } };
  }
}

/** Refuses a request because one field it needs was left out. */
export const missingField = (name: string): AppError => new AppError('invalid_input', { fields: { [name]: 'required' } });

/** PostgreSQL's code for a failed query, when the error is one. */
export function pgCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
}
