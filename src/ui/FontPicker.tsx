/**
 * Typeface picker: a menu button whose items each show their name in their
 * own face, which a native <select> cannot do reliably.
 *
 * Follows the same WAI-ARIA menu button pattern as ExportMenu (Down/Up open,
 * arrows move, Escape closes back onto the button, Tab moves on), with
 * menuitemradio items so the current choice is announced as checked.
 * Opening it loads every bundled face, so the previews draw in the real ones.
 */

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

import { BUNDLED_FONTS, GENERIC_FAMILIES, cssFontFamily } from "../core/fonts.ts";
import { placeMenu } from "./menuPlacement.ts";
import { rovingIndex } from "./rovingIndex.ts";
import { useAllFonts } from "./useFonts.ts";
import type { MessageId } from "../i18n/index.ts";
import { useT } from "../i18n/react.ts";

interface Choice {
  family: string;
  /** What the face is like; core/fonts.ts has the bundled faces' English descriptions. */
  hint: MessageId;
}

const HINTS: Record<string, MessageId> = {
  Inter: "inspector.font.inter",
  "Roboto Condensed": "inspector.font.robotoCondensed",
  "Roboto Slab": "inspector.font.robotoSlab",
  Nunito: "inspector.font.nunito",
  "JetBrains Mono": "inspector.font.jetbrainsMono",
  "sans-serif": "inspector.font.sansSerif",
  serif: "inspector.font.serif",
  monospace: "inspector.font.monospace",
};

export const FONT_CHOICES: readonly Choice[] = [
  ...BUNDLED_FONTS.map((font) => ({ family: font.family, hint: HINTS[font.family]! })),
  ...GENERIC_FAMILIES.map((family) => ({ family, hint: HINTS[family]! })),
];

/**
 * Room below the button that is enough to open downward and scroll: a few
 * faces. The full list is taller than the space under a field halfway down the
 * inspector, and flipping it above covered the toolbar.
 */
const MIN_BELOW_PX = 200;

interface Props {
  /** The current family, or null when a multi-selection mixes several. */
  value: string | null;
  onChange: (family: string) => void;
}

export function FontPicker({ value, onChange }: Props) {
  useAllFonts();
  const t = useT();
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const open = focusIndex !== null;
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemsRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const current = Math.max(
    0,
    FONT_CHOICES.findIndex((choice) => choice.family === value),
  );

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
        8,
        MIN_BELOW_PX,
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
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (focusIndex !== null && position) itemRefs.current[focusIndex]?.focus();
  }, [focusIndex, position]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setFocusIndex(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close() {
    setFocusIndex(null);
    buttonRef.current?.focus();
  }

  return (
    <div
      className="menu font-picker"
      ref={ref}
      onKeyDown={(event) => {
        if (!open) {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            event.stopPropagation();
            setFocusIndex(current);
          }
          return;
        }
        if (event.key === "Tab") {
          setFocusIndex(null);
          return;
        }
        if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
        if (event.key === "Escape") {
          event.preventDefault();
          close();
          return;
        }
        const at = itemRefs.current.findIndex((item) => item === document.activeElement);
        const next = rovingIndex(at, event.key, FONT_CHOICES.length, "vertical");
        if (next !== null) {
          event.preventDefault();
          setFocusIndex(next);
          itemRefs.current[next]?.focus();
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="font-picker-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("inspector.font.button", { name: value ?? t("common.mixed") })}
        onClick={() => (open ? setFocusIndex(null) : setFocusIndex(current))}
      >
        <span
          className="font-picker-name"
          style={value ? { fontFamily: cssFontFamily(value) } : undefined}
        >
          {value ?? t("common.mixed")}
        </span>
        <span aria-hidden="true">▾</span>
      </button>

      {open && (
        <div
          className="menu-items font-picker-items"
          role="menu"
          aria-label={t("inspector.font")}
          ref={itemsRef}
          style={position ?? { visibility: "hidden" }}
        >
          {FONT_CHOICES.map((choice, index) => (
            <button
              key={choice.family}
              ref={(node) => {
                itemRefs.current[index] = node;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={choice.family === value}
              tabIndex={-1}
              onClick={() => {
                close();
                if (choice.family !== value) onChange(choice.family);
              }}
            >
              <span className="menu-label" style={{ fontFamily: cssFontFamily(choice.family) }}>
                {choice.family}
              </span>
              <span className="menu-hint">{t(choice.hint)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
