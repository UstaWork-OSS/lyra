'use client';

import type { TextareaHTMLAttributes } from 'react';
import { FieldFrame, type FieldText } from '@/components/FieldFrame';

type Props = FieldText & { name: string } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id' | 'name' | 'className'>;

export function TextareaField({ label, hint, error, optional, ...textarea }: Props) {
  return (
    <FieldFrame label={label} hint={hint} error={error} optional={optional}>
      {(control) => <textarea className="textarea" {...textarea} {...control} />}
    </FieldFrame>
  );
}
