/**
 * Canvas zoom: the fit scale and the +/- steps.
 *
 * Fit used to stop at 100%, so a 2x1 label (406 x 203 dots) filled about a
 * third of a laptop-width panel, with the text too small to judge. It now
 * enlarges up to MAX_FIT_SCALE. The +/- buttons step through a fixed ladder of
 * round numbers rather than multiplying, so the readout says 150%, not 137%.
 */

/** Fit never enlarges past this: beyond it a tiny label is all blurry dots. */
export const MAX_FIT_SCALE = 4;

/** Never fit smaller than this, however small the panel. */
export const MIN_FIT_SCALE = 0.05;

/** The zoom levels +/- step through. */
export const ZOOM_STEPS: readonly number[] = [
  0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8,
];

interface Size {
  width: number;
  height: number;
}

/** Screen pixels kept free around the label, in total per axis. */
export type FitMargin = number | { x: number; y: number };

/**
 * The scale that fits `label` inside `panel` with `margin` screen pixels to
 * spare (split evenly either side), or `fallback` before the panel has been
 * measured. A margin can differ per axis: the rotate handle needs more room
 * above the label than anything needs beside it.
 */
export function fitScale(panel: Size, label: Size, margin: FitMargin, fallback: number): number {
  const marginX = typeof margin === "number" ? margin : margin.x;
  const marginY = typeof margin === "number" ? margin : margin.y;
  const byWidth = panel.width > 0 ? (panel.width - marginX) / label.width : fallback;
  const byHeight = panel.height > 0 ? (panel.height - marginY) / label.height : fallback;
  // A panel narrower than the margin would otherwise give a zero or negative
  // scale, which flips or collapses the whole canvas.
  return Math.max(MIN_FIT_SCALE, Math.min(MAX_FIT_SCALE, byWidth, byHeight));
}

/** Tolerance so a level that is already a step does not count as between steps. */
const EPSILON = 1e-3;

/** The next step up from `current`, which need not itself be a step. */
export function zoomIn(current: number): number {
  return ZOOM_STEPS.find((step) => step > current + EPSILON) ?? ZOOM_STEPS.at(-1)!;
}

/** The next step down from `current`. */
export function zoomOut(current: number): number {
  return ZOOM_STEPS.findLast((step) => step < current - EPSILON) ?? ZOOM_STEPS[0]!;
}

/** The readout, e.g. "274%". */
export function zoomLabel(scale: number): string {
  return `${Math.round(scale * 100)}%`;
}
