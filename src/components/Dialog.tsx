'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useLang } from '@/components/LangProvider';

type Props = {
  title: string;
  onClose: () => void;
  /** While something is being sent the dialog stays open. */
  busy?: boolean;
  /** Opens as a panel from the right, for the details of something in a list. */
  side?: boolean;
  children: ReactNode;
};

/**
 * A modal dialog, open for as long as it is rendered. The browser's own modal
 * keeps the focus inside; the focus goes back to where it was on closing.
 * Put the content in .modal-body and the buttons in .modal-footer.
 */
export function Dialog({ title, onClose, busy = false, side = false, children }: Props) {
  const { words } = useLang();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('.modal-body :is(input, select, textarea):not(:disabled)')?.focus();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={side ? 'modal modal-side' : 'modal'}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClose={(event) => {
        // A browser may close it on a second Escape without asking.
        const dialog = event.currentTarget;
        if (dialog.open) return;
        if (busy) dialog.showModal();
        else onClose();
      }}
    >
      <div className="modal-header">
        <h2 id={id}>{title}</h2>
        <button type="button" className="btn btn-ghost btn-icon" aria-label={words.ui.close} disabled={busy} onClick={onClose}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="m4 4 8 8M12 4l-8 8" />
          </svg>
        </button>
      </div>
      {children}
    </dialog>
  );
}
