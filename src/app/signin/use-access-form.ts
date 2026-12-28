'use client';

import { useState, type FormEvent } from 'react';
import { useLang } from '@/components/LangProvider';
import { fieldMessages } from '@/lib/api-client';
import type { SessionResponse } from '@/lib/contract';
import { useAction } from '@/lib/use-action';
import { accessProblems, readAccessForm, type AccessValues, type Problem } from './access-fields';

type Options = {
  asked: readonly (keyof AccessValues)[];
  newPassword?: boolean;
  send: (values: AccessValues) => Promise<SessionResponse>;
  /** The page to open once signed in. */
  goTo: string;
};

/** A form that ends in a session: checks it, sends it once and opens the studio. */
export function useAccessForm({ asked, newPassword = false, send, goTo }: Options) {
  const { lang, words } = useLang();
  const { run, pending, error } = useAction(send);
  const [problems, setProblems] = useState<Partial<Record<string, Problem>>>({});
  const [leaving, setLeaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = readAccessForm(new FormData(form));
    const found = accessProblems(values, asked, newPassword);
    setProblems(found);
    const first = asked.find((name) => found[name]);
    if (first) {
      form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const result = await run(values);
    if (!result?.ok) return;
    setLeaving(true);
    // A full load, so every part of the studio starts with the new session.
    window.location.replace(goTo);
  }

  const messages: Partial<Record<string, string>> = fieldMessages(error, lang);
  for (const [name, problem] of Object.entries(problems)) {
    if (problem) messages[name] = words.fieldErrors[problem];
  }
  return { onSubmit, messages, error, pending: pending || leaving };
}
