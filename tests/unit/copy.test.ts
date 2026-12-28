import { describe, expect, it } from 'vitest';
import { fill, words } from '@/lib/copy';
import { langFrom } from '@/lib/lang';

/** Every text by its path: { 'nav.home': 'Home' }. */
function texts(node: object, path = ''): Record<string, string> {
  return Object.fromEntries(
    Object.entries(node).flatMap(([key, value]) =>
      typeof value === 'string' ? [[`${path}${key}`, value]] : Object.entries(texts(value as object, `${path}${key}.`)),
    ),
  );
}

const marks = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(([mark]) => mark).sort();

describe('the shared words', () => {
  const en = texts(words.en);
  const tr = texts(words.tr);

  it('are there in both languages', () => {
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
    for (const text of [...Object.values(en), ...Object.values(tr)]) expect(text.trim()).not.toBe('');
  });

  it('take the same values in both languages', () => {
    for (const [path, text] of Object.entries(en)) expect(marks(tr[path]), path).toEqual(marks(text));
  });
});

describe('fill', () => {
  it('puts the values in and leaves an unknown mark', () => {
    expect(fill('{minutes} min, {other}', { minutes: 60 })).toBe('60 min, {other}');
  });
});

describe('langFrom', () => {
  it('is English unless the cookie says Turkish', () => {
    expect(langFrom('tr')).toBe('tr');
    expect(langFrom(undefined)).toBe('en');
    expect(langFrom('de')).toBe('en');
  });
});
