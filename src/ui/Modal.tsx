/**
 * A modal dialog that behaves like one. Every dialog in the app is built on it.
 *
 * A native <dialog> opened with showModal(), which puts it in the top layer and
 * makes the page behind it inert. On top of that:
 *
 * - focus moves to the first control inside when it opens (so a confirmation
 *   starts on Cancel, which comes first), and back inside if the control that
 *   had it disappears as the dialog's content changes;
 * - Tab wraps within it;
 * - Escape, or a click on the backdrop, closes it;
 * - focus returns to whatever opened it. Without that, a keyboard user who
 *   closes a dialog lands at the top of the page and has to tab all the way
 *   back;
 * - a dialog too long for the screen fades at the edge it continues past
 *   (data-scroll, see modalScroll.ts), so its actions are not missed.
 *
 * Every key pressed inside is kept from the editor's window-level shortcuts.
 * An inert background does not stop a keydown inside the dialog bubbling to
 * the window, where Escape would also deselect the element behind the dialog
 * and Delete would delete it.
 */

import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";

import { useT } from "../i18n/react.ts";
import { FOCUSABLE_SELECTOR, trapTarget } from "./focusTrap.ts";
import { scrollCue } from "./modalScroll.ts";

function updateScrollCue(dialog: HTMLElement) {
  const cue = scrollCue(dialog.scrollTop, dialog.scrollHeight, dialog.clientHeight);
  if ((dialog.dataset.scroll ?? "") === cue) return;
  dialog.dataset.scroll = cue;
  // The fade is sticky within the padding; these pull it out to the edge.
  const style = getComputedStyle(dialog);
  dialog.style.setProperty("--modal-pad-top", style.paddingTop);
  dialog.style.setProperty("--modal-pad-bottom", style.paddingBottom);
}

interface Props {
  /** Heading for the standard header, which also carries a Close button. */
  title?: ReactNode;
  /** Id of a heading the content provides itself, when there is no `title`. */
  labelledBy?: string;
  describedBy?: string;
  onClose: () => void;
  children: ReactNode;
  /** Class for the dialog box. Defaults to the standard panel look. */
  className?: string;
}

function focusables(root: HTMLElement | null): HTMLElement[] {
  return Array.from(root?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []);
}

export function Modal({ title, labelledBy, describedBy, onClose, children, className }: Props) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  /** Whether the current pointer press began outside the dialog box. */
  const pressedOutside = useRef(false);

  // Open, focus in; on the way out, close and hand focus back to the opener.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    (focusables(dialog)[0] ?? dialog).focus();
    return () => {
      if (dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // A dialog whose content changes (a form giving way to a progress bar) can
  // remove the focused control; put focus back inside rather than on the page.
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.contains(document.activeElement)) return;
    (focusables(dialog)[0] ?? dialog).focus();
  });

  // The scroll cue: after every render (the content may have grown), on
  // scroll, and when the window -- and so the dialog's room -- changes size.
  useEffect(() => {
    if (ref.current) updateScrollCue(ref.current);
  });
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const update = () => updateScrollCue(dialog);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const outside = (event: { clientX: number; clientY: number }) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return false;
    return (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    );
  };

  return (
    <dialog
      ref={ref}
      className={`modal ${className ?? "preview-modal-inner"}`}
      aria-labelledby={title !== undefined ? titleId : labelledBy}
      aria-describedby={describedBy}
      tabIndex={-1}
      // Escape via the browser's own cancel, and any other way it closes itself.
      onCancel={(event) => {
        event.preventDefault();
        closeRef.current();
      }}
      // A click on the backdrop lands on the dialog element, outside its box.
      // Only when the press began there too: a drag that starts inside is not
      // a dismissal.
      onScroll={(event) => updateScrollCue(event.currentTarget)}
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget && outside(event);
      }}
      onClick={(event) => {
        if (pressedOutside.current && event.target === event.currentTarget && outside(event)) {
          closeRef.current();
        }
        pressedOutside.current = false;
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") {
          event.preventDefault();
          closeRef.current();
          return;
        }
        if (event.key !== "Tab") return;
        const items = focusables(ref.current);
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
      {title !== undefined && (
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" onClick={onClose}>
            {t("app.close")}
          </button>
        </div>
      )}
      {children}
    </dialog>
  );
}
