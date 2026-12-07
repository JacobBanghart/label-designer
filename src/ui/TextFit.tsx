/**
 * The text inspector's fit section: says when text does not fit its box --
 * the same cut the label will print -- and offers shrink to fit.
 */

import type { TextElement } from "../core/document.ts";
import type { TextLayout } from "../core/textLayout.ts";
import { pxToPt } from "../core/units.ts";
import { useTextLayout } from "./TextNode.tsx";

interface Props {
  element: TextElement;
  dpi: number;
  onShrinkToFit: (on: boolean) => void;
}

/**
 * Lines that fit whole. Overflowing text is anchored at the box top, so this
 * is just how many line heights the box holds; the next line shows cut off.
 */
function fullLines(layout: TextLayout, heightPx: number): number {
  return Math.min(layout.totalLines, Math.floor((heightPx + 0.5) / layout.lineHeightPx));
}

export function TextFit({ element, dpi, onShrinkToFit }: Props) {
  const layout = useTextLayout(element);
  const shrunk = layout && element.shrinkToFit && layout.fontSizePx < element.fontSizePx;
  const pt = (px: number) => Number(pxToPt(px, dpi).toFixed(1));

  return (
    <div className="text-fit">
      {layout?.overflow && (
        <div className="fit-warning" role="status">
          <p>
            <strong>Text doesn&rsquo;t fit its box.</strong>{" "}
            {element.shrinkToFit
              ? `Even at the smallest size, ${pt(layout.fontSizePx)} pt, it is cut off when printed.`
              : `${fullLines(layout, element.heightPx)} of ${layout.totalLines} lines fit; the label is cut off exactly as shown.`}
          </p>
          {!element.shrinkToFit && (
            <button type="button" onClick={() => onShrinkToFit(true)}>
              Shrink to fit
            </button>
          )}
        </div>
      )}
      <label className="field-check">
        <input
          type="checkbox"
          checked={element.shrinkToFit ?? false}
          onChange={(event) => onShrinkToFit(event.target.checked)}
        />
        <span>Shrink to fit</span>
      </label>
      {shrunk && (
        <p className="hint">
          Printing at {pt(layout.fontSizePx)} pt to fit (set size {pt(element.fontSizePx)} pt).
        </p>
      )}
    </div>
  );
}
