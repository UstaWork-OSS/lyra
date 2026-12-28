import type { LocalizedText } from '@/lib/contract';
import { AppError, type FieldErrors } from './errors';
import { isLocalDate, isLocalTime } from './time';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const PHONE = /^\+?[0-9 ()-]+$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const CONTROL = /[\u0000-\u001f\u007f]/;
const CONTROL_BUT_LINES = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

/** An id from the address: one that cannot exist is not found. */
export function requireId(value: string): string {
  if (!isUuid(value)) throw new AppError('not_found');
  return value;
}

type TextRule = { max: number; min?: number; lines?: boolean };

/**
 * Reads named fields from an untrusted value. Only what is asked for is ever
 * read, so extra fields are ignored. Problems are gathered, and check()
 * reports them together; use no value before calling it.
 */
export class Input {
  private readonly source: Record<string, unknown>;
  private readonly errors: FieldErrors;
  private readonly prefix: string;

  constructor(value: unknown, prefix = '', errors: FieldErrors = {}) {
    const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);
    this.source = isObject ? (value as Record<string, unknown>) : {};
    this.prefix = prefix;
    this.errors = errors;
  }

  static query(request: Request): Input {
    return new Input(Object.fromEntries(new URL(request.url).searchParams));
  }

  fail(name: string, problem: FieldErrors[string]): void {
    this.errors[this.prefix + name] ??= problem;
  }

  check(): void {
    if (Object.keys(this.errors).length > 0) throw new AppError('invalid_input', { fields: this.errors });
  }

  /** True when the field was given with something in it. */
  has(name: string): boolean {
    const value = this.raw(name);
    return value !== undefined && value !== null && value !== '';
  }

  text(name: string, rule: TextRule): string {
    const value = this.raw(name);
    if (value === undefined || value === null) return this.bad(name, 'required', '');
    if (typeof value !== 'string') return this.bad(name, 'invalid', '');
    const text = value.trim();
    if (text === '' && rule.min !== 0) return this.bad(name, 'required', '');
    if ((rule.lines ? CONTROL_BUT_LINES : CONTROL).test(text)) return this.bad(name, 'invalid', '');
    if (text.length > rule.max) return this.bad(name, 'too_long', '');
    if (text.length < (rule.min ?? 1)) return this.bad(name, 'too_short', '');
    return text;
  }

  optionalText(name: string, rule: TextRule): string | null {
    if (!this.has(name)) return null;
    return this.text(name, { ...rule, min: 0 }) || null;
  }

  /** Kept exactly as typed, spaces included. */
  password(name: string, min = 1): string {
    const value = this.raw(name);
    if (typeof value !== 'string' || value === '') return this.bad(name, 'required', '');
    if ([...value].length < min) return this.bad(name, 'too_short', '');
    if (value.length > 200) return this.bad(name, 'too_long', '');
    return value;
  }

  email(name: string): string {
    const value = this.text(name, { max: 254 }).toLowerCase();
    return value && !EMAIL.test(value) ? this.bad(name, 'invalid', '') : value;
  }

  phone(name: string): string {
    const value = this.text(name, { max: 24 });
    const digits = value.replace(/\D/g, '').length;
    return value && (!PHONE.test(value) || digits < 7 || digits > 15) ? this.bad(name, 'invalid', '') : value;
  }

  integer(name: string, min: number, max: number): number {
    const value = this.raw(name);
    if (value === undefined || value === null) return this.bad(name, 'required', min);
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
      return this.bad(name, 'invalid', min);
    }
    return value;
  }

  /** A page number from the address; the first page when left out. */
  page(name = 'page'): number {
    if (!this.has(name)) return 1;
    const value = Number(this.raw(name));
    return Number.isInteger(value) && value >= 1 && value <= 100_000 ? value : this.bad(name, 'invalid', 1);
  }

  boolean(name: string): boolean {
    const value = this.raw(name);
    return typeof value === 'boolean' ? value : this.bad(name, value === undefined ? 'required' : 'invalid', false);
  }

  oneOf<T extends string | number>(name: string, allowed: readonly T[]): T {
    const value = this.raw(name);
    return allowed.find((item) => item === value) ?? this.bad(name, this.has(name) ? 'invalid' : 'required', allowed[0]);
  }

  id(name: string): string {
    return this.matching(name, isUuid);
  }

  optionalId(name: string): string | null {
    return this.has(name) ? this.id(name) : null;
  }

  idOrAny(name: string): string {
    return this.matching(name, (value) => value === 'any' || isUuid(value));
  }

  date(name: string): string {
    return this.matching(name, isLocalDate);
  }

  time(name: string): string {
    return this.matching(name, isLocalTime);
  }

  instant(name: string): Date {
    const value = this.matching(name, (text) => INSTANT.test(text) && !Number.isNaN(Date.parse(text)));
    return new Date(value || 0);
  }

  localized(name: string, rule: TextRule): LocalizedText {
    const both = this.nested(name);
    return { en: both.text('en', rule), tr: both.text('tr', rule) };
  }

  nested(name: string): Input {
    return new Input(this.raw(name), `${this.prefix}${name}.`, this.errors);
  }

  list(name: string, max: number): Input[] {
    return this.array(name, max).map((item, index) => new Input(item, `${this.prefix}${name}.${index}.`, this.errors));
  }

  /** Distinct ids; an empty list is fine. */
  ids(name: string, max: number): string[] {
    const values = this.array(name, max);
    const ids = values.filter(isUuid).map((id) => id.toLowerCase());
    return ids.length === values.length ? [...new Set(ids)] : this.bad(name, 'invalid', []);
  }

  private raw(name: string): unknown {
    return Object.hasOwn(this.source, name) ? this.source[name] : undefined;
  }

  private bad<T>(name: string, problem: FieldErrors[string], fallback: T): T {
    this.fail(name, problem);
    return fallback;
  }

  private array(name: string, max: number): unknown[] {
    const value = this.raw(name);
    if (!Array.isArray(value)) return this.bad(name, value === undefined ? 'required' : 'invalid', []);
    return value.length > max ? this.bad(name, 'too_long', []) : value;
  }

  private matching(name: string, valid: (value: string) => boolean): string {
    const value = this.raw(name);
    if (!this.has(name)) return this.bad(name, 'required', '');
    return typeof value === 'string' && valid(value) ? value : this.bad(name, 'invalid', '');
  }
}
