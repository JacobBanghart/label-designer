/**
 * A menu button: Export, Barcode, the print-options arrow, the phone's More
 * menu, and any other short list of actions.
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

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { placeMenu } from "./menuPlacement.ts";
import { rovingIndex } from "./rovingIndex.ts";

export interface ExportAction {
  id: string;
  label: string;
  hint: string;
  /** Drawn before the text: a label's thumbnail in the Labels menu. */
  icon?: ReactNode;
  run: () => void | Promise<void>;
}

interface Props {
  label: string;
  /** Accessible name, for a trigger whose visible label is just the arrow. */
  ariaLabel?: string;
  /**
   * An icon before the label. With one, the label is wrapped as a .tool-label
   * so the toolbar can show the icon alone where space is short.
   */
  icon?: ReactNode;
  actions: readonly ExportAction[];
}

export function ExportMenu({ label, ariaLabel, icon, actions }: Props) {
  /** Index of the item to focus once open; null while closed. */
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const open = focusIndex !== null;
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemsRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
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

  // Focus the current item once the menu is placed: while it is still hidden
  // for its measuring pass, it cannot take focus.
  useLayoutEffect(() => {
    if (focusIndex !== null && position) itemRefs.current[focusIndex]?.focus();
  }, [focusIndex, position]);

  // An outside click or tap closes the menu without stealing focus back.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setFocusIndex(null);
    };
    // Pointer rather than mouse events: a tap on the canvas suppresses the
    // emulated mousedown, which left the menu open under a finger.
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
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
        aria-label={ariaLabel}
        title={icon ? label : undefined}
        onClick={() => (open ? setFocusIndex(null) : setFocusIndex(0))}
        onKeyDown={onButtonKeyDown}
      >
        {icon}
        {icon && label ? <span className="tool-label">{`${label} `}</span> : null}
        {!icon && label ? `${label} ` : ""}
        <span aria-hidden="true">▾</span>
      </button>

      {open && (
        <div
          className="menu-items"
          role="menu"
          aria-label={ariaLabel ?? label}
          ref={itemsRef}
          // Hidden for the one layout pass before it has been measured.
          style={position ?? { visibility: "hidden" }}
        >
          {actions.map((action, index) => (
            <button
              key={action.id}
              ref={(node) => {
                itemRefs.current[index] = node;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={action.icon ? "has-icon" : undefined}
              onClick={() => {
                close();
                void action.run();
              }}
            >
              {action.icon ? (
                <>
                  {action.icon}
                  <span className="menu-text">
                    <span className="menu-label">{action.label}</span>
                    <span className="menu-hint">{action.hint}</span>
                  </span>
                </>
              ) : (
                <>
                  <span className="menu-label">{action.label}</span>
                  <span className="menu-hint">{action.hint}</span>
                </>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
