'use client';

import type { ReactNode } from 'react';
import { Callout } from '@/components/Callout';
import { Dialog } from '@/components/Dialog';
import { useLang } from '@/components/LangProvider';
import { errorMessage } from '@/lib/api-client';
import { useAction } from '@/lib/use-action';

type Props = {
  title: string;
  /** What will happen, and what cannot be undone. */
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** Does it. When it throws, the dialog stays open and shows why. */
  onConfirm: () => Promise<unknown>;
  /** Called on going back and after onConfirm succeeded. */
  onClose: () => void;
};

export function ConfirmDialog({ title, children, confirmLabel, danger = true, onConfirm, onClose }: Props) {
  const { lang, words } = useLang();
  const { run, pending, error } = useAction(onConfirm);

  async function confirm() {
    const result = await run();
    if (result?.ok) onClose();
  }

  return (
    <Dialog title={title} onClose={onClose} busy={pending}>
      <div className="modal-body">
        <div>{children}</div>
        {error ? <Callout tone="negative">{errorMessage(error, lang)}</Callout> : null}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn" disabled={pending} onClick={onClose}>
          {words.ui.back}
        </button>
        <button
          type="button"
          className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
          disabled={pending}
          aria-busy={pending}
          onClick={confirm}
        >
          {pending ? words.ui.working : confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
