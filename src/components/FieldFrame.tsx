'use client';

import { useId, type ReactNode } from 'react';
import { useLang } from '@/components/LangProvider';

export type FieldText = {
  label: string;
  hint?: string;
  error?: string;
  /** Marks a field that may stay empty. */
  optional?: boolean;
};

type ControlProps = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string };

/** The label, hint and error around one control, read together with it. */
export function FieldFrame({ label, hint, error, optional, children }: FieldText & { children: (control: ControlProps) => ReactNode }) {
  const { words } = useLang();
  const id = useId();
  const described = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ');
  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {label}
        {optional ? <span className="label-note"> ({words.ui.optional})</span> : null}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': described || undefined })}
      {hint ? (
        <p className="hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
