/**
 * The "ⓘ" beside Print: the print checklist in a small popover.
 *
 * A popover rather than text in the toolbar: the checklist is five settings,
 * which squeezed into the toolbar became three unreadable lines, and it is
 * needed once per printer setup rather than on every visit.
 *
 * Non-modal. It opens under its button, placed like a menu (clamped to the
 * screen); Escape, the close button or a click elsewhere closes it, and
 * keyboard focus goes back to the button.
 */

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

import { placeMenu } from "./menuPlacement.ts";
import { PrintChecklist } from "./PrintChecklist.tsx";
import type { PrintChecklistInput } from "./printChecklist.ts";

export function PrintTips(props: PrintChecklistInput) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    const place = () => {
      const button = buttonRef.current;
      const panel = panelRef.current;
      if (!button || !panel) return;
      const placed = placeMenu(
        button.getBoundingClientRect(),
        { width: panel.offsetWidth, height: panel.scrollHeight },
        { width: window.innerWidth, height: window.innerHeight },
      );
      setPosition({
        position: "fixed",
        left: placed.left,
        top: placed.top,
        maxHeight: placed.maxHeight,
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <div
      className="print-tips"
      ref={ref}
      onKeyDown={(event) => {
        if (!open) return;
        // Kept from the editor's shortcuts, which would deselect on Escape.
        if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
        if (event.key === "Escape") {
          event.preventDefault();
          close();
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="print-tips-button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Print tips"
        title="Print tips"
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true">ⓘ</span>
      </button>
      {open && (
        <div
          ref={panelRef}
          className="print-tips-panel"
          role="dialog"
          aria-labelledby={titleId}
          style={position ?? { visibility: "hidden" }}
        >
          <div className="print-tips-head">
            <h2 id={titleId}>Print tips</h2>
            <button type="button" aria-label="Close print tips" onClick={close}>
              ×
            </button>
          </div>
          <PrintChecklist {...props} />
        </div>
      )}
    </div>
  );
}
