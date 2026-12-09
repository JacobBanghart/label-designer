/**
 * Numeric position and size, in real units.
 *
 * Two problems this solves. First, there was no way to place an element
 * precisely at all -- only dragging and arrow-nudging, which is hopeless when
 * you want something exactly half an inch from the edge. Second, the whole app
 * is about physical size, but every number in the UI was raw device pixels;
 * "62px" means nothing to a person holding a 4x6 label.
 *
 * Values are stored as device pixels and converted only for display, so the
 * document never accumulates rounding drift from unit changes.
 */

import type { Element } from "../core/document.ts";
import { pxToUnit, unitPrecision, unitStep, unitToPx, type DisplayUnit } from "../core/units.ts";
import type { EditorAction } from "../editor/store.ts";
import { NumberInput } from "./NumberInput.tsx";
import { proportionalSize } from "./aspectLock.ts";
import { AlignToLabel } from "./AlignToLabel.tsx";
import { useT } from "../i18n/react.ts";

interface Props {
  element: Element;
  unit: DisplayUnit;
  dpi: number;
  dispatch: (action: EditorAction) => void;
  /**
   * A lock between Width and Height: while on, typing either one scales the
   * other with it. Only offered where proportions matter (images).
   */
  aspectLock?: { locked: boolean; onChange: (locked: boolean) => void };
}

export function GeometryFields({ element, unit, dpi, dispatch, aspectLock }: Props) {
  const update = (patch: Partial<Element>) => dispatch({ type: "update", id: element.id, patch });
  const t = useT();

  const show = (px: number) => Number(pxToUnit(px, unit, dpi).toFixed(unitPrecision(unit)));
  const step = unitStep(unit);

  const field = (label: string, value: number, apply: (px: number) => Partial<Element>) => (
    <label className="field">
      <span>{label}</span>
      <NumberInput
        step={step}
        value={show(value)}
        onValueChange={(next) => apply(unitToPx(next, unit, dpi))}
      />
    </label>
  );

  return (
    <>
      <div className="field-row">
        {field(t("inspector.geometry.x", { unit }), element.x, (x) => {
          update({ x });
          return {};
        })}
        {field(t("inspector.geometry.y", { unit }), element.y, (y) => {
          update({ y });
          return {};
        })}
      </div>
      <div className="field-row">
        {field(t("inspector.geometry.width", { unit }), element.widthPx, (widthPx) => {
          // A zero-size box is unselectable and invisible; keep at least a dot.
          update(
            aspectLock?.locked
              ? proportionalSize(element, { widthPx })
              : { widthPx: Math.max(1, widthPx) },
          );
          return {};
        })}
        {aspectLock && (
          <button
            type="button"
            className={aspectLock.locked ? "aspect-lock active" : "aspect-lock"}
            aria-pressed={aspectLock.locked}
            aria-label={t("inspector.geometry.lockAspect")}
            title={
              aspectLock.locked
                ? t("inspector.geometry.lockedTitle")
                : t("inspector.geometry.unlockedTitle")
            }
            onClick={() => aspectLock.onChange(!aspectLock.locked)}
          >
            <LockIcon locked={aspectLock.locked} />
          </button>
        )}
        {field(t("inspector.geometry.height", { unit }), element.heightPx, (heightPx) => {
          update(
            aspectLock?.locked
              ? proportionalSize(element, { heightPx })
              : { heightPx: Math.max(1, heightPx) },
          );
          return {};
        })}
      </div>
      <AlignToLabel dispatch={dispatch} />
    </>
  );
}

/** A padlock, shut or open. Drawn inline: no icon font, and it follows the text colour. */
function LockIcon({ locked }: { locked: boolean }) {
  return (
    <svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true" focusable="false">
      <rect x="1.5" y="7" width="11" height="8" rx="1.5" fill="currentColor" />
      <path
        d={locked ? "M4 7V4.5a3 3 0 0 1 6 0V7" : "M4 7V4.5a3 3 0 0 1 5.6-1.5"}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
