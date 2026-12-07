/**
 * Selecting and identifying elements without a pointer.
 *
 * The canvas is a bitmap: a keyboard or screen-reader user cannot point at an
 * element, and nothing in the DOM says what is there. These two pieces stand
 * in for that -- Tab steps the selection through the elements, and each step is
 * described in words.
 */

import type { Element, LabelDocument } from "../core/document.ts";
import { symbologyName } from "./barcodeName.ts";

/**
 * The element Tab (or Shift+Tab) should select next, in paint order, or null
 * when the step runs off the end.
 *
 * Null matters: it is what lets Tab leave the canvas after the last element
 * instead of cycling forever, so the canvas is never a keyboard trap. With a
 * multiple selection the most recently added element is the anchor.
 */
export function cycleSelection(
  elementIds: readonly string[],
  selectedIds: readonly string[],
  backwards: boolean,
): string | null {
  if (elementIds.length === 0) return null;
  const anchor = selectedIds[selectedIds.length - 1];
  const index = anchor === undefined ? -1 : elementIds.indexOf(anchor);

  if (index === -1) return backwards ? elementIds[elementIds.length - 1]! : elementIds[0]!;
  const next = backwards ? index - 1 : index + 1;
  return next < 0 || next >= elementIds.length ? null : elementIds[next]!;
}

const MAX_QUOTED = 40;

/** Collapse whitespace and cut long text, so an address does not get read out whole. */
function quote(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const cut = flat.length > MAX_QUOTED ? `${flat.slice(0, MAX_QUOTED - 1)}…` : flat;
  return `'${cut}'`;
}

/** A short spoken name for one element: what it is, and what it says. */
export function describeElement(element: Element): string {
  switch (element.kind) {
    case "text": {
      const base = element.text.trim() ? `Text ${quote(element.text)}` : "Empty text";
      return element.binding ? `${base}, variable ${element.binding}` : base;
    }
    case "barcode": {
      const name = element.symbology === "qr" ? "QR code" : `${symbologyName(element)} barcode`;
      return element.binding
        ? `${name}, variable ${element.binding}`
        : `${name} ${quote(element.value)}`;
    }
    case "image":
      return element.name?.trim() ? `Image ${quote(element.name.trim())}` : "Image";
    case "rect":
      return element.filled ? "Filled rectangle" : "Rectangle";
    case "ellipse":
      return element.filled ? "Filled ellipse" : "Ellipse";
    case "line":
      return "Line";
    case "arrow":
      return "Arrow";
    case "freehand":
      return "Pen stroke";
  }
}

/**
 * What kind of thing an element is, in the terms describeElement speaks:
 * "barcode:ean13", "rect:filled". Not its content -- a change here (Code 128
 * switched to EAN-13) is worth announcing, a keystroke in its value is not.
 */
export function elementIdentity(element: Element): string {
  if (element.kind === "barcode") return `barcode:${element.symbology}`;
  if (element.kind === "rect" || element.kind === "ellipse") {
    return `${element.kind}:${element.filled ? "filled" : "outline"}`;
  }
  return element.kind;
}

/**
 * The selection in words, for an aria-live region: "Text 'Widget', 2 of 5".
 *
 * The position is in paint order, so it also tells a screen-reader user where
 * Bring forward / Send back has put the element.
 */
export function describeSelection(doc: LabelDocument, selectedIds: readonly string[]): string {
  const selected = doc.elements.filter((el) => selectedIds.includes(el.id));
  if (selected.length === 0) return "Nothing selected";
  if (selected.length > 1) {
    return `${selected.length} of ${doc.elements.length} elements selected`;
  }
  const element = selected[0]!;
  const position = doc.elements.indexOf(element) + 1;
  return `${describeElement(element)}, ${position} of ${doc.elements.length}`;
}
