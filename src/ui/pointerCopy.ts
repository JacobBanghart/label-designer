/**
 * Instructions worded for the pointer in hand.
 *
 * "Click" on a phone reads as written for someone else, and "double-click" or
 * "scroll over" describe gestures a finger does not have. Each hint here takes
 * whether the pointer is coarse (see useCoarsePointer) and says "tap" for a
 * finger, "click" for a mouse. Each is a whole sentence per pointer, not a
 * word dropped into one, so a translation can put the verb where its grammar
 * wants it.
 */

import { t } from "../i18n/index.ts";

/** The Design tab with nothing selected. */
export function nothingSelectedHint(coarse: boolean): string {
  return t(coarse ? "canvas.hint.nothingSelected.touch" : "canvas.hint.nothingSelected.mouse");
}

/** Under the small printer-output preview, which opens full size. */
export function enlargeHint(coarse: boolean): string {
  return t(coarse ? "canvas.hint.enlarge.touch" : "canvas.hint.enlarge.mouse");
}

/** The text inspector's tip on the gestures that have no other on-screen trace. */
export function textGestureTip(coarse: boolean): string {
  return t(coarse ? "canvas.hint.textGesture.touch" : "canvas.hint.textGesture.mouse");
}
