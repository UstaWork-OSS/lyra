import type { ReactNode } from 'react';

type Props = { tone?: 'info' | 'positive' | 'warning' | 'negative'; children: ReactNode };

/** A message beside the content. A negative one, such as a failed form, is announced at once. */
export function Callout({ tone = 'info', children }: Props) {
  return (
    <div className={`callout callout-${tone}`} role={tone === 'negative' ? 'alert' : 'note'}>
      <div>{children}</div>
    </div>
  );
}
