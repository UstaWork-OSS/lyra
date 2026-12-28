import { describe, expect, it } from 'vitest';
import { bookWords } from '@/app/book/copy';
import { manageWords } from '@/app/manage/copy';

function texts(node: object, path = ''): [string, string][] {
  return Object.entries(node).flatMap(([key, value]): [string, string][] =>
    typeof value === 'string' ? [[path + key, value]] : texts(value as object, `${path}${key}.`),
  );
}

const marks = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(([mark]) => mark).sort();

describe.each([
  ['booking', bookWords],
  ['managing a booking', manageWords],
])('the words for %s', (_, words) => {
  it('are there in both languages and take the same values', () => {
    const tr = new Map(texts(words.tr));
    const en = texts(words.en);
    expect([...tr.keys()].sort()).toEqual(en.map(([path]) => path).sort());
    for (const [path, text] of en) {
      expect(text.trim(), path).not.toBe('');
      expect(tr.get(path)?.trim(), path).toBeTruthy();
      expect(marks(tr.get(path) ?? ''), path).toEqual(marks(text));
    }
  });
});
