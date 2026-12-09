/**
 * Where a barcode element's symbol sits inside its box, in whole device
 * pixels. The editor's BarcodeNode and the rasterizer both draw from this, so
 * the bars on screen and the bars on the label are the same rectangles.
 *
 * `layoutBarcode` already makes every module a whole number of pixels; this
 * adds the two things it cannot know: the caption split, and an origin
 * snapped so the element's position and rotation do not put every bar edge on
 * a half pixel (see core/pixelSnap.ts).
 */

import type { BarcodeElement } from "../document.ts";
import { snapToDevicePixel } from "../pixelSnap.ts";
import { isTwoDimensional, layoutBarcode, type BarcodeLayout } from "./index.ts";

export interface BarcodePlacement {
  layout: BarcodeLayout;
  /** Top-left of the symbol (quiet zone included), relative to the box's top-left. */
  originX: number;
  originY: number;
  /** Height of the bars of a linear symbol, in whole pixels. */
  barHeight: number;
  showCaption: boolean;
  captionSize: number;
}

export type PlacementResult =
  | { ok: true; placement: BarcodePlacement }
  | { ok: false; error: string };

export function placeBarcode(el: BarcodeElement): PlacementResult {
  const result = layoutBarcode(
    { symbology: el.symbology, value: el.value, ecc: el.ecc },
    { widthPx: el.widthPx, heightPx: el.heightPx },
  );
  if (!result.ok) return result;
  const { layout } = result;

  const captionSize = Math.min(layout.moduleSizePx * 7, el.heightPx * 0.22);
  const showCaption = el.showText && !isTwoDimensional(el.symbology) && captionSize >= 6;
  // The caption eats into the bars rather than overflowing the box. Rounded,
  // because a fractional bar height leaves a grey bottom edge that the 1-bit
  // threshold resolves differently from one bar to the next.
  const barHeight = Math.max(
    1,
    Math.round(showCaption ? layout.heightPx - captionSize : layout.heightPx),
  );

  const origin = snapToDevicePixel(el, layout.offsetX, layout.offsetY);
  return {
    ok: true,
    placement: {
      layout,
      originX: origin.x,
      originY: origin.y,
      barHeight,
      showCaption,
      captionSize,
    },
  };
}
