/**
 * A 2D context for measuring text in the browser, shared by everything in the
 * UI that needs a text layout: the canvas text node, the inline editor, the
 * overflow warnings and merge validation.
 *
 * Measuring on a different canvas than the one drawn on is fine: metrics
 * depend on the font, not the canvas, and the rasterizer measures on yet
 * another one -- which is exactly why the editor and the print agree.
 */

import type { TextMeasureContext } from "../core/textLayout.ts";

let shared: TextMeasureContext | null | undefined;

export function measureContext(): TextMeasureContext | null {
  if (shared === undefined) {
    shared = globalThis.document?.createElement("canvas").getContext("2d") ?? null;
  }
  return shared;
}
