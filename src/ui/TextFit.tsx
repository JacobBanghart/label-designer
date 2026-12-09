/**
 * The text inspector's fit section: what happens when the text is longer
 * than its box -- grow the box (the default for new text), shrink the type,
 * or keep a fixed box and cut the text off -- and a warning when it is cut.
 */

import type { TextElement } from "../core/document.ts";
import type { TextLayout } from "../core/textLayout.ts";
import { pxToPt } from "../core/units.ts";
import { useTextLayout } from "./TextNode.tsx";

export type TextFitMode = "grow" | "shrink" | "fixed";

/** The mode an element is in. Older documents carry neither flag: a fixed box. */
export function textFitMode(el: Pick<TextElement, "autoHeight" | "shrinkToFit">): TextFitMode {
  if (el.shrinkToFit) return "shrink";
  return el.autoHeight ? "grow" : "fixed";
}

/** The patch that puts an element into `mode`; the two flags never both on. */
export function textFitPatch(mode: TextFitMode): Pick<TextElement, "autoHeight" | "shrinkToFit"> {
  return { autoHeight: mode === "grow", shrinkToFit: mode === "shrink" };
}

const MODES: readonly { value: TextFitMode; label: string; title: string }[] = [
  { value: "grow", label: "Grow box", title: "The box grows taller to hold every line" },
  { value: "shrink", label: "Shrink text", title: "The type gets smaller until it fits the box" },
  { value: "fixed", label: "Fixed box", title: "The box keeps its size; extra lines are cut off" },
];

interface Props {
  element: TextElement;
  dpi: number;
  onFit: (patch: Pick<TextElement, "autoHeight" | "shrinkToFit">) => void;
}

/**
 * Lines that fit whole. Overflowing text is anchored at the box top, so this
 * is just how many line heights the box holds; the next line shows cut off.
 */
function fullLines(layout: TextLayout, heightPx: number): number {
  return Math.min(layout.totalLines, Math.floor((heightPx + 0.5) / layout.lineHeightPx));
}

export function TextFit({ element, dpi, onFit }: Props) {
  const layout = useTextLayout(element);
  const mode = textFitMode(element);
  const shrunk = layout && mode === "shrink" && layout.fontSizePx < element.fontSizePx;
  const pt = (px: number) => Number(pxToPt(px, dpi).toFixed(1));

  return (
    <div className="text-fit">
      {layout?.overflow && (
        <div className="fit-warning" role="status">
          <p>
            <strong>Text doesn&rsquo;t fit its box.</strong>{" "}
            {mode === "shrink"
              ? `Even at the smallest size, ${pt(layout.fontSizePx)} pt, it is cut off when printed.`
              : `${fullLines(layout, element.heightPx)} of ${layout.totalLines} lines fit; the label is cut off exactly as shown.`}
          </p>
          {mode === "fixed" && (
            <div className="fit-warning-actions">
              <button type="button" onClick={() => onFit(textFitPatch("grow"))}>
                Grow box
              </button>
              <button type="button" onClick={() => onFit(textFitPatch("shrink"))}>
                Shrink to fit
              </button>
            </div>
          )}
        </div>
      )}
      <div className="field">
        <span id={`text-fit-${element.id}`}>Long text</span>
        <div className="segmented" role="group" aria-labelledby={`text-fit-${element.id}`}>
          {MODES.map(({ value, label, title }) => (
            <button
              key={value}
              type="button"
              title={title}
              aria-pressed={mode === value}
              className={mode === value ? "active" : ""}
              onClick={() => onFit(textFitPatch(value))}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {shrunk && (
        <p className="hint">
          Printing at {pt(layout.fontSizePx)} pt to fit (set size {pt(element.fontSizePx)} pt).
        </p>
      )}
    </div>
  );
}
