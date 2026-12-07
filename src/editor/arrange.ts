/**
 * Paint-order changes for a whole selection at once.
 */

import type { LabelDocument } from "../core/document.ts";

/**
 * Move every selected element one step forward (towards the top) or backward.
 *
 * A contiguous run of selected elements moves as a block, keeping its internal
 * order; an element already at the end it is moving towards stays put.
 */
export function reorderElements(
  doc: LabelDocument,
  ids: readonly string[],
  direction: "forward" | "backward",
): LabelDocument {
  const elements = [...doc.elements];
  const selected = (i: number) => ids.includes(elements[i]!.id);
  let changed = false;

  const swap = (i: number, j: number) => {
    [elements[i], elements[j]] = [elements[j]!, elements[i]!];
    changed = true;
  };

  if (direction === "forward") {
    for (let i = elements.length - 2; i >= 0; i--) {
      if (selected(i) && !selected(i + 1)) swap(i, i + 1);
    }
  } else {
    for (let i = 1; i < elements.length; i++) {
      if (selected(i) && !selected(i - 1)) swap(i, i - 1);
    }
  }

  return changed ? { ...doc, elements } : doc;
}

/**
 * Move one element to `index` in paint order (0 is the bottom), for dragging a
 * row in the Layers list. Out-of-range indexes clamp to the ends.
 *
 * One call is one document, so a drag that jumps several places is one undo
 * step rather than one per place passed.
 */
export function moveElementTo(doc: LabelDocument, id: string, index: number): LabelDocument {
  const from = doc.elements.findIndex((el) => el.id === id);
  if (from === -1) return doc;
  const to = Math.max(0, Math.min(doc.elements.length - 1, index));
  if (to === from) return doc;
  const elements = [...doc.elements];
  elements.splice(to, 0, elements.splice(from, 1)[0]!);
  return { ...doc, elements };
}
