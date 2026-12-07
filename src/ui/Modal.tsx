/**
 * A modal dialog that behaves like one.
 *
 * Focus moves into the dialog when it opens, Tab stays inside it, Escape or a
 * click on the backdrop closes it, and focus goes back to whatever opened it.
 * Without the last part a keyboard user who closes a dialog lands at the top of
 * the page and has to tab all the way back.
 *
 * Every key pressed inside is kept from the editor's window-level shortcuts:
 * otherwise Escape would also deselect the element behind the dialog, and
 * Delete would delete it.
 */

import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";

import { FOCUSABLE_SELECTOR, trapTarget } from "./focusTrap.ts";

interface Props {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Extra class on the dialog box, for per-dialog sizing. */
  className?: string;
}

export function Modal({ title, onClose, children, className }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // Remember the opener before focus moves, and hand focus back on close.
  useLayoutEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const box = boxRef.current;
    const first = box?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    (first ?? box)?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // The page behind must not scroll under a modal on a phone.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return (
    <div
      className="preview-modal"
      onMouseDown={(event) => {
        // Backdrop only: a drag that starts inside and ends outside is not a dismissal.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={boxRef}
        className={className ? `preview-modal-inner ${className}` : "preview-modal-inner"}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") {
            event.preventDefault();
            onClose();
            return;
          }
          if (event.key !== "Tab") return;
          const items = Array.from(
            boxRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [],
          );
          const active = document.activeElement as HTMLElement | null;
          const target = trapTarget(
            items,
            active && items.includes(active) ? active : null,
            event.shiftKey,
          );
          if (target) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
