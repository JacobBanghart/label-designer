/**
 * Instructions worded for the pointer in hand.
 *
 * "Click" on a phone reads as written for someone else, and "double-click" or
 * "scroll over" describe gestures a finger does not have. Each hint here takes
 * whether the pointer is coarse (see useCoarsePointer) and says "tap" for a
 * finger, "click" for a mouse.
 */

/** "tap" or "click", capitalised for the start of a sentence when asked. */
export function pressWord(coarse: boolean, capitalised = false): string {
  const word = coarse ? "tap" : "click";
  return capitalised ? word[0].toUpperCase() + word.slice(1) : word;
}

/** The Design tab with nothing selected. */
export function nothingSelectedHint(coarse: boolean): string {
  return `Add a text element, or ${pressWord(coarse)} one on the label to edit it. Drag to move, use the handles to resize and rotate.`;
}

/** Under the small printer-output preview, which opens full size. */
export function enlargeHint(coarse: boolean): string {
  return `${pressWord(coarse, true)} to enlarge.`;
}

/** The text inspector's tip on the gestures that have no other on-screen trace. */
export function textGestureTip(coarse: boolean): string {
  return coarse
    ? "Tip: double-tap the selected text to type on the label."
    : "Tip: scroll over the selected text to resize it; double-click it, or press Enter, to type on the label.";
}
