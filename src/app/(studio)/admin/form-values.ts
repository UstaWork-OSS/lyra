import type { BusinessHours } from '@/lib/contract';

/** The messages of a form's fields, by the field's name in the request. */
export type Problems = Partial<Record<string, string>>;

export function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

/** Catches a mistyped address; the server decides. */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** A whole number of at least min, or null. */
export function wholeNumber(value: string, min = 0): number | null {
  return /^\d{1,9}$/.test(value) && Number(value) >= min ? Number(value) : null;
}

/** '1850', '1.850', '1,850.50' or '1850,5' in kuruş; null for anything else. */
export function parsePrice(value: string): number | null {
  const match = /^(\d{1,3}(?:([.,])\d{3}(?:\2\d{3})*)|\d+)(?:[.,](\d{1,2}))?$/.exec(value.replace(/[₺\s]/g, ''));
  if (!match) return null;
  const kurus = Number(match[1].replace(/[.,]/g, '')) * 100 + Number((match[3] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(kurus) ? kurus : null;
}

/** A price as its field shows it. */
export function priceText(kurus: number): string {
  return kurus % 100 === 0 ? String(kurus / 100) : (kurus / 100).toFixed(2);
}

/** An open day has to close after it opens. */
export function closesTooEarly({ closed, open, close }: BusinessHours): boolean {
  return !closed && (!open || !close || close <= open);
}

export function hasProblems(problems: Problems): boolean {
  return Object.values(problems).some(Boolean);
}

/** Once the messages are shown, goes to the first field that has one. */
export function focusFirstProblem(form: HTMLFormElement): void {
  requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}
