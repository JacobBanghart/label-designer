/**
 * How an image will survive the trip to 1 bit.
 *
 * The canvas shows images in full colour and grey; the printer burns only
 * black. Two things went wrong between them. Photos defaulted to "Line art"
 * (a hard threshold), so their greys showed on screen and vanished on the
 * label. And a mid-tone logo -- orange, say -- thresholds to nothing at all,
 * with nothing on the canvas to say so.
 *
 * Both checks here are pure functions of RGBA pixels, so they are tested
 * directly; the UI only decodes the image and calls them.
 */

import type { ImageElement } from "../core/document.ts";
import { computeHalftoneMask, Paint } from "../raster/index.ts";

/** Perceptual luminance (0-255) of a pixel, composited against white. */
function luminance(rgba: ArrayLike<number>, i: number): number {
  const alpha = rgba[i + 3]! / 255;
  const lum = 0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]!;
  return lum * alpha + 255 * (1 - alpha);
}

/** Mid-tones: neither near-white paper nor near-black ink. */
const MID_LOW = 40;
const MID_HIGH = 215;

/**
 * Whether an image is continuous-tone (a photograph) rather than line art (a
 * logo, a screenshot, a scan of text).
 *
 * A photo spreads its pixels across many grey levels; line art sits on a few
 * flat colours, with mid-tones only along anti-aliased edges. So: a good share
 * of the pixels must be mid-tone, AND those mid-tones must be spread over many
 * distinct levels -- a flat orange logo is all mid-tone, but one level.
 */
export function isContinuousTone(rgba: ArrayLike<number>, width: number, height: number): boolean {
  const n = width * height;
  if (n === 0) return false;
  const histogram = new Uint32Array(256);
  for (let p = 0; p < n; p++) histogram[Math.round(luminance(rgba, p * 4))]!++;

  let mid = 0;
  let levels = 0;
  for (let level = MID_LOW; level <= MID_HIGH; level++) {
    const count = histogram[level]!;
    mid += count;
    // A level counts once it holds a meaningful sliver of the image, so
    // scattered edge pixels do not add up to "many levels".
    if (count >= n * 0.001) levels++;
  }
  return mid / n >= 0.2 && levels >= 48;
}

export interface InkReport {
  /** Ink the canvas shows: summed darkness, in pixel units. */
  shownInk: number;
  /** Pixels the printer will burn. */
  printedInk: number;
  /** printedInk / shownInk, or 1 when there is nothing to show. */
  kept: number;
}

/**
 * Compare the ink an image shows on the canvas with the ink it prints.
 *
 * `rgba` is the image at its on-label pixel size, as the rasterizer sees it.
 * The canvas shows the image inverted when `invert` is on (keeping alpha), so
 * the shown ink is measured the same way.
 */
export function inkReport(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  el: Pick<ImageElement, "halftone" | "threshold" | "invert">,
): InkReport {
  const n = width * height;
  let shownInk = 0;
  for (let p = 0; p < n; p++) {
    const i = p * 4;
    const alpha = rgba[i + 3]! / 255;
    const lum = 0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]!;
    const darkness = el.invert ? lum / 255 : 1 - lum / 255;
    shownInk += darkness * alpha;
  }

  const mask = computeHalftoneMask(rgba, width, height, el);
  let printedInk = 0;
  for (let p = 0; p < n; p++) if (mask[p] === Paint.Black) printedInk++;

  return { shownInk, printedInk, kept: shownInk > 0 ? printedInk / shownInk : 1 };
}

/**
 * Whether the 1-bit result loses most of what the canvas shows: the image has
 * visible ink (at least 1% of its area), and under half of it prints.
 */
export function losesMostInk(report: InkReport, width: number, height: number): boolean {
  return report.shownInk >= width * height * 0.01 && report.kept < 0.5;
}
