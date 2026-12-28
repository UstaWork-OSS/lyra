'use client';

import type { InputHTMLAttributes } from 'react';
import { FieldFrame, type FieldText } from '@/components/FieldFrame';

type Props = FieldText & { name: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'name' | 'className'>;

/** A labelled input with its hint and its error read together. */
export function Field({ label, hint, error, optional, ...input }: Props) {
  return (
    <FieldFrame label={label} hint={hint} error={error} optional={optional}>
      {(control) => <input className="input" {...input} {...control} />}
    </FieldFrame>
  );
}
