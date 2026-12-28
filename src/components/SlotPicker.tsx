'use client';

import { useLang } from '@/components/LangProvider';
import { errorMessage } from '@/lib/api-client';
import type { Instant, SlotsResponse } from '@/lib/contract';
import type { Loaded } from '@/lib/use-api';

type Props = {
  /** What useApi gave for the chosen day. */
  slots: Loaded<SlotsResponse>;
  value: Instant | null;
  onChange: (startsAt: Instant) => void;
};

/** The free start times of one day, with their loading, empty and error states. */
export function SlotPicker({ slots, value, onChange }: Props) {
  const { lang, words } = useLang();
  if (slots.status === 'loading') {
    return (
      <p className="small muted" role="status">
        {words.home.timesLoading}
      </p>
    );
  }
  if (slots.status === 'error') {
    return (
      <div className="spread" role="alert">
        <p className="small muted">{errorMessage(slots.error, lang)}</p>
        <button type="button" className="btn btn-sm" onClick={slots.reload}>
          {words.error.retry}
        </button>
      </div>
    );
  }
  if (slots.data.slots.length === 0) {
    return (
      <p className="small muted" role="status">
        {words.ui.noTimes}
      </p>
    );
  }
  return (
    <div className="slots" role="group" aria-label={words.home.times}>
      {slots.data.slots.map(({ startsAt, time }) => (
        <button key={startsAt} type="button" className="slot" aria-pressed={startsAt === value} onClick={() => onChange(startsAt)}>
          {time}
        </button>
      ))}
    </div>
  );
}
