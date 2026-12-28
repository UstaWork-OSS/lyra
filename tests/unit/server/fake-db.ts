type Answer = unknown[] | ((values: unknown[]) => unknown[]);

/** Stands in for the pool: the first pattern a query matches gives its rows, and every query is kept. */
export class FakeDb {
  answers: [RegExp, Answer][] = [];
  sent: { text: string; values: unknown[] }[] = [];

  query = async (text: string, values: unknown[] = []) => {
    this.sent.push({ text, values });
    const answer = this.answers.find(([pattern]) => pattern.test(text))?.[1] ?? [];
    const rows = typeof answer === 'function' ? answer(values) : answer;
    return { rows, rowCount: rows.length };
  };

  connect = async () => ({ query: this.query, release: () => {} });

  reset(answers: [RegExp, Answer][]): void {
    this.answers = answers;
    this.sent = [];
  }

  /** The values of every query that matches. */
  valuesOf(pattern: RegExp): unknown[][] {
    return this.sent.filter(({ text }) => pattern.test(text)).map(({ values }) => values);
  }
}
