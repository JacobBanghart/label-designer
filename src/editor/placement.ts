/**
 * Where a newly added element lands.
 *
 * Every creator centres its element on the label, which is right for the first
 * one and wrong for the rest: add text, a barcode and a QR code and all three
 * sat exactly on top of each other, the later ones hiding the earlier. These
 * move a new element somewhere it can be seen, without ever putting it off the
 * label.
 */

import type { Element, LabelDocument } from "../core/document.ts";
import { resolveGeometry, type LabelGeometry } from "../core/label.ts";
import { clampIntoBounds, isOutOfBounds } from "./bounds.ts";
import { boundingBox, type Box } from "./snapping.ts";

/** Boxes that merely touch, or overlap by less than this, do not collide. */
const TOUCH_PX = 1;

function overlaps(a: Box, b: Box): boolean {
  return (
    a.left < b.right - TOUCH_PX &&
    b.left < a.right - TOUCH_PX &&
    a.top < b.bottom - TOUCH_PX &&
    b.top < a.bottom - TOUCH_PX
  );
}

function at<T extends Element>(element: T, x: number, y: number): T {
  return { ...element, x: Math.round(x), y: Math.round(y) };
}

/**
 * `element` moved to the free spot nearest where it was created, or, on a label
 * too full to have one, cascaded down and right from there so it at least does
 * not sit exactly on an existing element.
 *
 * Returned unchanged when it already overlaps nothing, or when it is too big to
 * fit on the label anywhere (it stays centred, and the clipping warning says
 * so).
 */
export function placeFree<T extends Element>(doc: LabelDocument, element: T): T {
  const geometry = resolveGeometry(doc.sizeId, doc.orientation, doc.dpi);
  if (isOutOfBounds(element, geometry)) return element;
  return nearestFree(doc, element, geometry) ?? cascade(doc, element, geometry);
}

/**
 * `element` itself if it overlaps nothing on the label, else the nearest free
 * grid position to it, else null (no room, or it does not fit the label).
 */
function nearestFree<T extends Element>(
  doc: LabelDocument,
  element: T,
  geometry: LabelGeometry,
): T | null {
  if (isOutOfBounds(element, geometry)) return null;
  const others = doc.elements.filter((el) => el.id !== element.id).map((el) => boundingBox(el));
  const free = (candidate: T) =>
    !isOutOfBounds(candidate, geometry) &&
    others.every((box) => !overlaps(box, boundingBox(candidate)));

  if (free(element)) return element;

  // Nearest free grid position to the intended one.
  const step = Math.max(4, Math.round(Math.min(geometry.widthPx, geometry.heightPx) / 40));
  let best: T | null = null;
  let bestDistance = Infinity;
  for (let y = 0; y + element.heightPx <= geometry.heightPx; y += step) {
    for (let x = 0; x + element.widthPx <= geometry.widthPx; x += step) {
      const distance = (x - element.x) ** 2 + (y - element.y) ** 2;
      if (distance >= bestDistance) continue;
      const candidate = at(element, x, y);
      if (!free(candidate)) continue;
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Down-right from the intended spot (then up-left, once that runs off the
 * label) to the first position no existing element starts at.
 */
function cascade<T extends Element>(doc: LabelDocument, element: T, geometry: LabelGeometry): T {
  const step = Math.max(8, Math.round(Math.min(geometry.widthPx, geometry.heightPx) * 0.04));
  const taken = (candidate: T) =>
    doc.elements.some(
      (el) => Math.abs(el.x - candidate.x) < step / 2 && Math.abs(el.y - candidate.y) < step / 2,
    );

  for (let k = 0; k <= 40; k++) {
    for (const sign of [1, -1]) {
      const candidate = at(element, element.x + sign * k * step, element.y + sign * k * step);
      if (!isOutOfBounds(candidate, geometry) && !taken(candidate)) return candidate;
    }
  }
  return element;
}

/**
 * `element` centred on `point` (label pixels), for a file dropped at that spot.
 * Pulled back toward the label's centre as far as needed to lie fully on it.
 */
export function placeAt<T extends Element>(
  doc: LabelDocument,
  element: T,
  point: { x: number; y: number },
): T {
  const geometry = resolveGeometry(doc.sizeId, doc.orientation, doc.dpi);
  const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), Math.max(0, max));
  const wanted = at(
    element,
    clamp(point.x - element.widthPx / 2, geometry.widthPx - element.widthPx),
    clamp(point.y - element.heightPx / 2, geometry.heightPx - element.heightPx),
  );
  if (!isOutOfBounds(wanted, geometry)) return wanted;

  // Round stock: the corners of the bounding square are off the label. Walk
  // toward the centre until the element is on it.
  const centreX = (geometry.widthPx - element.widthPx) / 2;
  const centreY = (geometry.heightPx - element.heightPx) / 2;
  for (let t = 0.1; t < 1; t += 0.1) {
    const candidate = at(
      element,
      wanted.x + (centreX - wanted.x) * t,
      wanted.y + (centreY - wanted.y) * t,
    );
    if (!isOutOfBounds(candidate, geometry)) return candidate;
  }
  return at(element, centreX, centreY);
}

/** Each try at a smaller size is this fraction of the last. */
const SHRINK_STEP = 0.85;

/**
 * Like placeFree, but for an image: on a label with no free spot big enough,
 * try it smaller (about its own centre, proportions kept) before giving up and
 * stacking it on the artwork. A new logo dropped over a full shipping label
 * landed in the middle of the address; a smaller one in the free corner is
 * what was meant, and a corner handle restores its size.
 *
 * Never below `minScale` of the size it came in at; past that, placeFree.
 */
export function placeFreeShrinking<T extends Element>(
  doc: LabelDocument,
  element: T,
  minScale = 0.35,
): T {
  const geometry = resolveGeometry(doc.sizeId, doc.orientation, doc.dpi);
  const asIs = nearestFree(doc, element, geometry);
  if (asIs) return asIs;
  for (let scale = SHRINK_STEP; scale >= minScale; scale *= SHRINK_STEP) {
    const widthPx = Math.max(1, Math.round(element.widthPx * scale));
    const heightPx = Math.max(1, Math.round(element.heightPx * scale));
    const smaller = {
      ...element,
      widthPx,
      heightPx,
      x: Math.round(element.x + (element.widthPx - widthPx) / 2),
      y: Math.round(element.y + (element.heightPx - heightPx) / 2),
    };
    const spot = nearestFree(doc, smaller, geometry);
    if (spot) return spot;
  }
  return placeFree(doc, element);
}

/**
 * "Move onto label" for elements that hang off it.
 *
 * Pushing each to the nearest edge -- the old behaviour, clampIntoBounds --
 * often dropped it on top of something else. Instead each goes back to the
 * last position it had on the label (from the undo history: usually where it
 * was before the drag that took it off), keeping its present size. One that
 * was never on the label at its present size goes to the free spot nearest
 * the edge it was pushed to, or to that edge when the label has no room.
 */
export function bringOntoLabel(
  doc: LabelDocument,
  ids: readonly string[],
  past: readonly LabelDocument[],
): LabelDocument {
  const geometry = resolveGeometry(doc.sizeId, doc.orientation, doc.dpi);
  let result = doc;
  for (const id of ids) {
    const element = result.elements.find((el) => el.id === id);
    if (!element || !isOutOfBounds(element, geometry)) continue;

    let target: Element | null = null;
    for (let i = past.length - 1; i >= 0 && !target; i--) {
      const earlier = past[i]!.elements.find((el) => el.id === id);
      if (!earlier) continue;
      const restored = at(element, earlier.x, earlier.y);
      if (!isOutOfBounds(restored, geometry)) target = restored;
    }
    if (!target) {
      const clamped = clampIntoBounds(result, [id]).elements.find((el) => el.id === id)!;
      target = nearestFree(result, clamped, geometry) ?? clamped;
    }

    const placed = target;
    result = { ...result, elements: result.elements.map((el) => (el.id === id ? placed : el)) };
  }
  return result;
}
