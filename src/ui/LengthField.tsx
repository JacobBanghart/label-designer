/**
 * A thickness or radius, in the chosen display unit.
 *
 * Stroke width, corner radius and arrowhead size were always device pixels
 * while positions beside them were in inches or millimetres, so one panel mixed
 * two units with nothing to say which was which. They now follow the Units
 * setting like every other length. Stored values stay device pixels.
 */

import { pxToUnit, unitPrecision, unitToPx, type DisplayUnit } from "../core/units.ts";
import { NumberInput } from "./NumberInput.tsx";
import { useT } from "../i18n/react.ts";

/**
 * Arrow-key step for small lengths: about one printer dot, not the 0.05 in
 * that suits positions -- a 0.05 in stroke is already 10 dots thick.
 */
export function fineStep(unit: DisplayUnit): number {
  return unit === "in" ? 0.005 : unit === "mm" ? 0.1 : 1;
}

/** Device pixels shown in `unit`, rounded to what is meaningful at 203 DPI. */
export function showLength(px: number, unit: DisplayUnit, dpi: number): number {
  return Number(pxToUnit(px, unit, dpi).toFixed(unitPrecision(unit)));
}

interface Props {
  label: string;
  /** Null when a multi-selection mixes several values; the field reads "Mixed". */
  valuePx: number | null;
  unit: DisplayUnit;
  dpi: number;
  /** Bounds in device pixels. */
  minPx?: number;
  maxPx?: number;
  onChange: (px: number) => void;
}

export function LengthField({ label, valuePx, unit, dpi, minPx = 0, maxPx, onChange }: Props) {
  const t = useT();
  return (
    <label className="field">
      <span>{t("inspector.lengthLabel", { label, unit })}</span>
      <NumberInput
        step={fineStep(unit)}
        min={showLength(minPx, unit, dpi)}
        max={maxPx === undefined ? undefined : showLength(maxPx, unit, dpi)}
        value={valuePx === null ? null : showLength(valuePx, unit, dpi)}
        placeholder={valuePx === null ? t("common.mixed") : undefined}
        onValueChange={(next) => {
          const px = unitToPx(next, unit, dpi);
          onChange(Math.min(maxPx ?? Infinity, Math.max(minPx, px)));
        }}
      />
    </label>
  );
}
