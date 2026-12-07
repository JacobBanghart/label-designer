/**
 * Export as a menu rather than three toolbar buttons.
 *
 * The three formats are not equally important -- PDF and PNG are artifacts you
 * hand to someone, JSON is a save file -- and spending three toolbar slots on
 * an action taken occasionally crowded out the tools used constantly.
 */

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

import { placeMenu } from "./menuPlacement.ts";

export interface ExportAction {
  id: string;
  label: string;
  hint: string;
  run: () => void | Promise<void>;
}

interface Props {
  label: string;
  /** Accessible name, for a trigger whose visible label is just the arrow. */
  ariaLabel?: string;
  actions: readonly ExportAction[];
}

export function ExportMenu({ label, ariaLabel, actions }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemsRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CSSProperties | null>(null);

  /*
   * Placed in viewport coordinates and clamped to the screen (see
   * menuPlacement.ts). Measured before paint, so it never flashes in the wrong
   * place, and again whenever the page lays out differently underneath it.
   */
  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    const place = () => {
      const button = buttonRef.current;
      const items = itemsRef.current;
      if (!button || !items) return;
      const placed = placeMenu(
        button.getBoundingClientRect(),
        { width: items.offsetWidth, height: items.scrollHeight },
        { width: window.innerWidth, height: window.innerHeight },
      );
      setPosition({
        position: "fixed",
        left: placed.left,
        top: placed.top,
        right: "auto",
        maxHeight: placed.maxHeight,
      });
    };
    place();
    window.addEventListener("resize", place);
    // Capture: a scroll in any container (the phone's tool row) moves the button.
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  // Close on an outside click or Escape, the two things every menu must do.
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    // Pointer rather than mouse events: a tap on the canvas suppresses the
    // emulated mousedown, which left the menu open under a finger.
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="menu" ref={ref}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen(!open)}
      >
        {label ? `${label} ▾` : "▾"}
      </button>

      {open && (
        <div
          className="menu-items"
          role="menu"
          ref={itemsRef}
          // Hidden for the one layout pass before it has been measured.
          style={position ?? { visibility: "hidden" }}
        >
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                void action.run();
              }}
            >
              <span className="menu-label">{action.label}</span>
              <span className="menu-hint">{action.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
