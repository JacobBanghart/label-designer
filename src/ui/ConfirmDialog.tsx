/**
 * A small yes/no question, asked with `await confirm.ask(...)`.
 *
 * Used sparingly: the app prefers undo to confirmation (see Toast.tsx). This is
 * for the few things undo cannot take back, like labels already fed through a
 * printer.
 *
 * Built on <dialog> with showModal(), which gives focus containment, Escape to
 * cancel and an inert background for free. Focus starts on Cancel, the first
 * button: these questions guard against an accidental go, so a stray Enter
 * should not be the thing that answers yes.
 */

import { useCallback, useEffect, useRef, useState } from "react";

export interface ConfirmOptions {
  title: string;
  detail?: string;
  confirmLabel: string;
  cancelLabel?: string;
}

interface Pending extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

export interface ConfirmController {
  ask: (options: ConfirmOptions) => Promise<boolean>;
  pending: Pending | null;
  answer: (ok: boolean) => void;
}

export function useConfirm(): ConfirmController {
  const [pending, setPending] = useState<Pending | null>(null);

  const ask = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        // A question asked over an unanswered one cancels the first.
        setPending((previous) => {
          previous?.resolve(false);
          return { ...options, resolve };
        });
      }),
    [],
  );

  const answer = useCallback((ok: boolean) => {
    setPending((current) => {
      current?.resolve(ok);
      return null;
    });
  }, []);

  return { ask, pending, answer };
}

export function ConfirmDialog({ pending, answer }: Pick<ConfirmController, "pending" | "answer">) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (pending && !dialog.open) dialog.showModal();
    if (!pending && dialog.open) dialog.close();
  }, [pending]);

  return (
    <dialog
      ref={ref}
      className="confirm-dialog"
      aria-labelledby="confirm-title"
      aria-describedby={pending?.detail ? "confirm-detail" : undefined}
      // Escape, or the browser closing it: either way, not a yes.
      onCancel={(event) => {
        event.preventDefault();
        answer(false);
      }}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog element itself.
        if (event.target === event.currentTarget) answer(false);
      }}
    >
      {pending && (
        <div className="confirm-dialog-inner">
          <h2 id="confirm-title">{pending.title}</h2>
          {pending.detail && <p id="confirm-detail">{pending.detail}</p>}
          <div className="confirm-dialog-actions">
            <button type="button" onClick={() => answer(false)}>
              {pending.cancelLabel ?? "Cancel"}
            </button>
            <button type="button" className="primary" onClick={() => answer(true)}>
              {pending.confirmLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
