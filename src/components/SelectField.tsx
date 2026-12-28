'use client';

import type { SelectHTMLAttributes } from 'react';
import { FieldFrame, type FieldText } from '@/components/FieldFrame';

type Props = FieldText & { name: string } & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id' | 'name' | 'className'>;

/** A labelled select; its options are the children. */
export function SelectField({ label, hint, error, optional, ...select }: Props) {
  return (
    <FieldFrame label={label} hint={hint} error={error} optional={optional}>
      {(control) => <select className="select" {...select} {...control} />}
    </FieldFrame>
  );
}
