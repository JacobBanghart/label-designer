/**
 * Which element is under a point, by document geometry alone.
 *
 * Konva hit-tests against whatever it has drawn, and that includes the
 * selection transformer: double-clicking an unselected text element selects
 * it on the first click, its resize handles appear, and on a small element the
 * second click lands on a handle -- so Konva never sees a double-click on the
 * text. Asking the document instead makes double-click-to-edit independent of
 * what is drawn on top.
 */

import { isShapeElement, type Element } from "../core/document.ts";

/** Whether (x, y) is inside the element's box, honouring its rotation. */
export function containsPoint(element: Element, x: number, y: number): boolean {
  const cx = element.x + element.widthPx / 2;
  const cy = element.y + element.heightPx / 2;
  // Rotate the point into the element's own unrotated frame.
  const angle = (-element.rotation * Math.PI) / 180;
  const dx = x - cx;
  const dy = y - cy;
  const localX = dx * Math.cos(angle) - dy * Math.sin(angle);
  const localY = dx * Math.sin(angle) + dy * Math.cos(angle);
  return Math.abs(localX) <= element.widthPx / 2 && Math.abs(localY) <= element.heightPx / 2;
}

/**
 * The topmost element whose box contains the point, or null.
 *
 * Shapes are skipped, matching the editor: an outline rectangle is not a click
 * target across its whole interior, so text framed by one stays reachable.
 */
export function elementAt(elements: readonly Element[], x: number, y: number): Element | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    const element = elements[i]!;
    if (!isShapeElement(element) && containsPoint(element, x, y)) return element;
  }
  return null;
}

/**
 * The topmost element whose box holds (x, y), shapes included -- for a
 * right-click, which means "this thing here" even inside an outlined frame.
 */
export function topmostAt(elements: readonly Element[], x: number, y: number): Element | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    if (containsPoint(elements[i]!, x, y)) return elements[i]!;
  }
  return null;
}
