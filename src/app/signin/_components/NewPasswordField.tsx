'use client';

import { useState } from 'react';
import { Field } from '@/components/Field';
import { useLang } from '@/components/LangProvider';
import { accessWords } from '../copy';

/** The field for choosing a password, which can be shown to check the typing. */
export function NewPasswordField({ error }: { error?: string }) {
  const { lang } = useLang();
  const [shown, setShown] = useState(false);
  const t = accessWords[lang].fields;
  return (
    <div className="stack stack-2">
      <Field
        label={t.chosen}
        name="password"
        type={shown ? 'text' : 'password'}
        autoComplete="new-password"
        autoCapitalize="none"
        spellCheck={false}
        aria-required
        hint={t.chosenHint}
        error={error}
      />
      <label className="check small">
        <input type="checkbox" checked={shown} onChange={(event) => setShown(event.target.checked)} />
        {t.reveal}
      </label>
    </div>
  );
}
