/**
 * The text inspector's fit section: what happens when the text is longer
 * than its box -- grow the box (the default for new text), shrink the type,
 * or keep a fixed box and cut the text off -- and a warning when it is cut.
 */

import type { TextElement } from "../core/document.ts";
import type { TextLayout } from "../core/textLayout.ts";
import { pxToPt } from "../core/units.ts";
import { useTextLayout } from "./TextNode.tsx";
import type { MessageId } from "../i18n/index.ts";
import { rich, useT } from "../i18n/react.ts";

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

const MODES: readonly { value: TextFitMode; label: MessageId; title: MessageId }[] = [
  { value: "grow", label: "inspector.fit.grow", title: "inspector.fit.growTitle" },
  { value: "shrink", label: "inspector.fit.shrink", title: "inspector.fit.shrinkTitle" },
  { value: "fixed", label: "inspector.fit.fixed", title: "inspector.fit.fixedTitle" },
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
  const t = useT();

  return (
    <div className="text-fit">
      {layout?.overflow && (
        <div className="fit-warning" role="status">
          <p>
            {rich(
              mode === "shrink"
                ? t("inspector.fit.overflowShrink", { size: pt(layout.fontSizePx) })
                : t("inspector.fit.overflowLines", {
                    fit: fullLines(layout, element.heightPx),
                    total: layout.totalLines,
                  }),
              { b: (text) => <strong>{text}</strong> },
            )}
          </p>
          {mode === "fixed" && (
            <div className="fit-warning-actions">
              <button type="button" onClick={() => onFit(textFitPatch("grow"))}>
                {t("inspector.fit.grow")}
              </button>
              <button type="button" onClick={() => onFit(textFitPatch("shrink"))}>
                {t("inspector.fit.shrinkToFit")}
              </button>
            </div>
          )}
        </div>
      )}
      <div className="field">
        <span id={`text-fit-${element.id}`}>{t("inspector.fit.heading")}</span>
        <div className="segmented" role="group" aria-labelledby={`text-fit-${element.id}`}>
          {MODES.map(({ value, label, title }) => (
            <button
              key={value}
              type="button"
              title={t(title)}
              aria-pressed={mode === value}
              className={mode === value ? "active" : ""}
              onClick={() => onFit(textFitPatch(value))}
            >
              {t(label)}
            </button>
          ))}
        </div>
      </div>
      {shrunk && (
        <p className="hint">
          {t("inspector.fit.shrunk", {
            size: pt(layout.fontSizePx),
            setSize: pt(element.fontSizePx),
          })}
        </p>
      )}
    </div>
  );
}
