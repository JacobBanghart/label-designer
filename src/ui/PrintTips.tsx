/**
 * The "ⓘ" beside Print: the print checklist in a small popover.
 *
 * A popover rather than text in the toolbar: the checklist is five settings,
 * which squeezed into the toolbar became three unreadable lines, and it is
 * needed once per printer setup rather than on every visit.
 *
 * Non-modal. It opens under its button, placed like a menu (clamped to the
 * screen), and takes focus so a keyboard or screen-reader user lands in it;
 * Escape, the close button or a click elsewhere closes it, and keyboard focus
 * goes back to the button.
 *
 * It is measured out of the flow (fixed, hidden, at 0,0). Measured in the
 * flow, its 320px pushed the toolbar's buttons aside -- the Print tips button
 * included -- and it was then placed under where the button had been pushed
 * to, about 290px left of and 40px below the real one.
 */

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

import { useT } from "../i18n/react.ts";
import { placeMenu } from "./menuPlacement.ts";
import { PrintChecklist } from "./PrintChecklist.tsx";
import type { PrintChecklistInput } from "./printChecklist.ts";

export function PrintTips({
  onExportPdf,
  ...props
}: PrintChecklistInput & { onExportPdf?: () => void }) {
  const t = useT();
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

  // Focus moves in once it is placed: while hidden it cannot take focus.
  const placed = position !== null;
  useEffect(() => {
    if (open && placed) panelRef.current?.focus({ preventScroll: true });
  }, [open, placed]);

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
      onBlur={(event) => {
        // Tabbing past it closes it: left open, it covered what focus moved on to.
        const next = event.relatedTarget as Node | null;
        if (open && next && !event.currentTarget.contains(next)) setOpen(false);
      }}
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
        aria-label={t("print.tips.title")}
        title={t("print.tips.title")}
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
          tabIndex={-1}
          style={position ?? { position: "fixed", left: 0, top: 0, visibility: "hidden" }}
        >
          <div className="print-tips-head">
            <h2 id={titleId}>{t("print.tips.title")}</h2>
            <button type="button" aria-label={t("print.tips.close")} onClick={close}>
              ×
            </button>
          </div>
          <PrintChecklist
            {...props}
            onExportPdf={
              onExportPdf &&
              (() => {
                close();
                onExportPdf();
              })
            }
          />
        </div>
      )}
    </div>
  );
}
