import { describe, expect, it } from 'vitest';
import { availabilityWords } from '@/app/(studio)/availability/copy';
import {
  dayProblem,
  fullWeek,
  periodOf,
  sameWeek,
  timeOffProblems,
  timeOffSpan,
  timeOptions,
  withAnotherRange,
  type TimeOffDraft,
} from '@/app/(studio)/availability/week-draft';
import { scheduleWords } from '@/app/(studio)/schedule/copy';
import { accessWords } from '@/app/signin/copy';

const range = (start: string, end: string) => ({ start, end });

describe('the week', () => {
  it('always has seven days with their intervals in order', () => {
    const week = fullWeek([{ weekday: 2, ranges: [range('14:00', '18:00'), range('09:00', '12:00')] }]);
    expect(week).toHaveLength(7);
    expect(week[1].ranges[0].start).toBe('09:00');
    expect(sameWeek(week, [{ weekday: 2, ranges: [range('09:00', '12:00'), range('14:00', '18:00')] }])).toBe(true);
    expect(sameWeek(week, [])).toBe(false);
  });

  it('finds intervals that end too early or overlap, but not ones that touch', () => {
    expect(dayProblem([range('12:00', '12:00')])).toBe('order');
    expect(dayProblem([range('13:00', '18:00'), range('09:00', '14:00')])).toBe('overlap');
    expect(dayProblem([range('09:00', '13:00'), range('13:00', '18:00')])).toBeNull();
    expect(dayProblem([])).toBeNull();
  });

  it('adds an interval after the last one, or as a break in it', () => {
    expect(withAnotherRange([], '09:00', '20:00')).toEqual([range('09:00', '20:00')]);
    expect(withAnotherRange([range('09:00', '13:00')], '09:00', '20:00')?.[1]).toEqual(range('14:00', '20:00'));
    const split = withAnotherRange([range('09:00', '20:00')], '09:00', '20:00');
    expect(split).toEqual([range('09:00', '14:00'), range('15:00', '20:00')]);
    expect(withAnotherRange([range('18:00', '20:00')], '09:00', '20:00')).toBeNull();
  });

  it('keeps a chosen time that is not on the quarter hour', () => {
    expect(timeOptions('09:00', '09:30', ['09:10'])).toEqual(['09:00', '09:10', '09:15', '09:30']);
  });
});

describe('time off', () => {
  const draft: TimeOffDraft = { from: '2026-12-30', to: '2026-12-31', wholeDays: true, startTime: '09:00', endTime: '12:00' };

  it('ends whole days at the next midnight and shows them as the same days', () => {
    expect(periodOf(draft)).toEqual({ startDate: '2026-12-30', startTime: '00:00', endDate: '2027-01-01', endTime: '00:00' });
    const span = timeOffSpan({ startsAt: '2026-12-29T21:00:00Z', endsAt: '2026-12-31T21:00:00Z' });
    expect(span).toEqual({ first: '2026-12-30', last: '2026-12-31', times: null });
  });

  it('names what is missing or in the wrong order', () => {
    expect(timeOffProblems(draft, '2026-12-28')).toEqual({});
    expect(timeOffProblems({ ...draft, from: '', to: '' }, '2026-12-28')).toEqual({ from: 'required', to: 'required' });
    expect(timeOffProblems({ ...draft, to: '2026-12-29' }, '2026-12-28')).toEqual({ to: 'order' });
    expect(timeOffProblems(draft, '2027-01-01')).toEqual({ to: 'past' });
    const hours = { ...draft, to: draft.from, wholeDays: false, endTime: '08:00' };
    expect(timeOffProblems(hours, '2026-12-28')).toEqual({ endTime: 'order' });
  });
});

describe('the words of the staff screens', () => {
  function texts(node: object, path = ''): [string, string][] {
    return Object.entries(node).flatMap(([key, value]): [string, string][] =>
      typeof value === 'string' ? [[`${path}${key}`, value]] : texts(value as object, `${path}${key}.`),
    );
  }
  const marks = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(([mark]) => mark).sort();

  it.each([
    ['access', accessWords],
    ['schedule', scheduleWords],
    ['availability', availabilityWords],
  ])('%s: both languages have every text with the same values', (_, { en, tr }) => {
    const turkish = new Map(texts(tr));
    expect([...turkish.keys()].sort()).toEqual(texts(en).map(([path]) => path).sort());
    for (const [path, text] of texts(en)) {
      expect(turkish.get(path)?.trim(), path).toBeTruthy();
      expect(marks(turkish.get(path) ?? ''), path).toEqual(marks(text));
    }
  });
});
