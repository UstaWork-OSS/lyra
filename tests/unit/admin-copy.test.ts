import { describe, expect, it } from 'vitest';
import { adminWords } from '@/app/(studio)/admin/copy';
import { closesTooEarly, looksLikeEmail } from '@/app/(studio)/admin/form-values';
import { dashboardWords } from '@/app/(studio)/dashboard/copy';

/** Every text by its path. */
function texts(node: object, path = ''): Record<string, string> {
  return Object.fromEntries(
    Object.entries(node).flatMap(([key, value]) =>
      typeof value === 'string' ? [[`${path}${key}`, value]] : Object.entries(texts(value as object, `${path}${key}.`)),
    ),
  );
}

const marks = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(([mark]) => mark).sort();

describe.each([
  ['administration', adminWords],
  ['dashboard', dashboardWords],
])('the words of the %s', (_name, words) => {
  it('are there in both languages and take the same values', () => {
    const en = texts(words.en);
    const tr = texts(words.tr);
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
    for (const [path, text] of Object.entries(en)) {
      expect(text.trim(), path).not.toBe('');
      expect(tr[path].trim(), path).not.toBe('');
      expect(marks(tr[path]), path).toEqual(marks(text));
    }
  });
});

describe('closesTooEarly', () => {
  it('asks an open day to close after it opens', () => {
    expect(closesTooEarly({ weekday: 1, closed: false, open: '09:00', close: '20:00' })).toBe(false);
    expect(closesTooEarly({ weekday: 1, closed: false, open: '09:00', close: '09:00' })).toBe(true);
    expect(closesTooEarly({ weekday: 1, closed: false, open: null, close: null })).toBe(true);
    expect(closesTooEarly({ weekday: 7, closed: true, open: null, close: null })).toBe(false);
  });
});

describe('looksLikeEmail', () => {
  it('catches a mistyped address', () => {
    expect(looksLikeEmail('ada@studio.example')).toBe(true);
    for (const value of ['ada', 'ada@studio', 'a da@studio.example']) expect(looksLikeEmail(value), value).toBe(false);
  });
});
