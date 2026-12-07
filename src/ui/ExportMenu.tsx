/**
 * A menu button: Export, Barcode, and any other short list of actions.
 *
 * Export is a menu rather than three toolbar buttons because the three formats
 * are not equally important -- PDF and PNG are artifacts you hand to someone,
 * JSON is a save file -- and spending three toolbar slots on an action taken
 * occasionally crowded out the tools used constantly.
 *
 * Follows the WAI-ARIA menu button pattern: opening moves focus into the menu,
 * Up/Down/Home/End move through it, Escape closes it and puts focus back on its
 * button, and Tab closes it and moves on.
 */

import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { rovingIndex } from "./rovingIndex.ts";

export interface ExportAction {
  id: string;
  label: string;
  hint: string;
  run: () => void | Promise<void>;
}

interface Props {
  label: string;
  actions: readonly ExportAction[];
}

export function ExportMenu({ label, actions }: Props) {
  /** Index of the item to focus once open; null while closed. */
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const open = focusIndex !== null;
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (focusIndex !== null) itemRefs.current[focusIndex]?.focus();
  }, [focusIndex]);

  // An outside click closes the menu without stealing focus back.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setFocusIndex(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  function close() {
    setFocusIndex(null);
    buttonRef.current?.focus();
  }

  function onButtonKeyDown(event: KeyboardEvent) {
    if (open) return;
    // Down (or Enter/Space, via click) opens on the first item, Up on the last.
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      setFocusIndex(event.key === "ArrowDown" ? 0 : actions.length - 1);
    }
  }

  function onMenuKeyDown(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === "Tab") {
      // Let focus move on naturally; the menu just should not stay open behind it.
      setFocusIndex(null);
      return;
    }
    // Nothing typed inside an open menu may reach the editor's shortcuts:
    // Escape would also deselect the element, arrows would nudge it, and a
    // letter would switch tools. Ctrl/Cmd chords still go through.
    if (!event.ctrlKey && !event.metaKey) event.stopPropagation();

    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    const current = itemRefs.current.findIndex((item) => item === document.activeElement);
    const next = rovingIndex(current, event.key, actions.length, "vertical");
    if (next !== null) {
      event.preventDefault();
      setFocusIndex(next);
      itemRefs.current[next]?.focus();
    }
  }

  return (
    <div className="menu" ref={ref} onKeyDown={onMenuKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? setFocusIndex(null) : setFocusIndex(0))}
        onKeyDown={onButtonKeyDown}
      >
        {label} <span aria-hidden="true">▾</span>
      </button>

      {open && (
        <div className="menu-items" role="menu" aria-label={label}>
          {actions.map((action, index) => (
            <button
              key={action.id}
              ref={(node) => {
                itemRefs.current[index] = node;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                close();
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
