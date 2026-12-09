/**
 * A small yes/no question, asked with `await confirm.ask(...)`.
 *
 * Used sparingly: the app prefers undo to confirmation (see Toast.tsx). This is
 * for the few things undo cannot take back, like labels already fed through a
 * printer.
 *
 * Built on Modal (a showModal() <dialog>): focus containment, an inert
 * background, Escape or a backdrop click to cancel, keys kept from the editor's
 * shortcuts, and focus back where it was afterwards. Focus starts on Cancel,
 * the first button: these questions guard against an accidental go, so a stray
 * Enter should not be the thing that answers yes.
 */

import { useCallback, useState, type ReactNode } from "react";

import { useT } from "../i18n/react.ts";
import { Modal } from "./Modal.tsx";

export interface ConfirmOptions {
  title: string;
  detail?: string;
  /** Extra content under the detail, such as a list of warnings. */
  body?: ReactNode;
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
  const t = useT();
  if (!pending) return null;
  return (
    <Modal
      className="confirm-dialog"
      labelledBy="confirm-title"
      describedBy={pending.detail ? "confirm-detail" : undefined}
      // Escape, a backdrop click, or the browser closing it: not a yes.
      onClose={() => answer(false)}
    >
      <div className="confirm-dialog-inner">
        <h2 id="confirm-title">{pending.title}</h2>
        {pending.detail && <p id="confirm-detail">{pending.detail}</p>}
        {pending.body}
        <div className="confirm-dialog-actions">
          <button type="button" onClick={() => answer(false)}>
            {pending.cancelLabel ?? t("app.cancel")}
          </button>
          <button type="button" className="primary" onClick={() => answer(true)}>
            {pending.confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
