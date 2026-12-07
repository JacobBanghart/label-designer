/**
 * Where a newly added element lands.
 *
 * Every creator centres its element on the label, which is right for the first
 * one and wrong for the rest: add text, a barcode and a QR code and all three
 * sat exactly on top of each other, the later ones hiding the earlier. These
 * move a new element somewhere it can be seen, without ever putting it off the
 * label.
 */

import { placeBarcode } from "../core/barcode/placement.ts";
import {
  isBarcodeElement,
  isFilledShape,
  isImageElement,
  isTextElement,
  type Element,
  type LabelDocument,
  type ShapeElement,
} from "../core/document.ts";
import { documentGeometry, type LabelGeometry } from "../core/label.ts";
import { createShapeElement, type ShapeKind } from "./operations.ts";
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
  const geometry = documentGeometry(doc);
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
  inset = 0,
  framesAreOpen = false,
): T | null {
  const inside = (candidate: T) => !isOutOfBounds(grow(candidate, inset), geometry);
  if (isOutOfBounds(element, geometry)) return null;
  const others = obstacles(doc, element, framesAreOpen);
  const free = (candidate: T) =>
    inside(candidate) && others.every((box) => !overlaps(box, boundingBox(candidate)));

  if (free(element)) return element;

  // Nearest free grid position to the intended one.
  let best: T | null = null;
  let bestDistance = Infinity;
  for (const [x, y] of gridPositions(element, geometry, inset)) {
    const distance = (x - element.x) ** 2 + (y - element.y) ** 2;
    if (distance >= bestDistance) continue;
    const candidate = at(element, x, y);
    if (!free(candidate)) continue;
    best = candidate;
    bestDistance = distance;
  }
  return best;
}

/**
 * The boxes the other elements occupy. With `framesAreOpen`, an outlined
 * (unfilled) rectangle or ellipse occupies only its outline, so a new element
 * can go inside a frame -- the name badge is one big frame around everything.
 */
function obstacles(doc: LabelDocument, element: Element, framesAreOpen: boolean): Box[] {
  const boxes: Box[] = [];
  for (const el of doc.elements) {
    if (el.id === element.id) continue;
    const box = boundingBox(el);
    if (!framesAreOpen || !isFilledShape(el) || el.filled || el.rotation !== 0) {
      boxes.push(box);
      continue;
    }
    const width = box.right - box.left;
    const height = box.bottom - box.top;
    // How far in from the box the outline (and a rounded corner) reaches; an
    // ellipse leaves free only the rectangle inscribed in it.
    const ellipse = el.kind === "ellipse";
    const corner = ellipse ? 0 : el.cornerRadiusPx * (1 - Math.SQRT1_2);
    const tx = el.strokeWidthPx + (ellipse ? (width * (1 - Math.SQRT1_2)) / 2 : corner);
    const ty = el.strokeWidthPx + (ellipse ? (height * (1 - Math.SQRT1_2)) / 2 : corner);
    if (2 * tx >= width || 2 * ty >= height) {
      boxes.push(box);
      continue;
    }
    const { left, top, right, bottom } = box;
    boxes.push(
      makeBox(left, top, right, top + ty),
      makeBox(left, bottom - ty, right, bottom),
      makeBox(left, top, left + tx, bottom),
      makeBox(right - tx, top, right, bottom),
    );
  }
  return boxes;
}

function makeBox(left: number, top: number, right: number, bottom: number): Box {
  return { left, top, right, bottom, centreX: (left + right) / 2, centreY: (top + bottom) / 2 };
}

/** `element`'s box grown by `by` on every side, for testing the safe inset. */
function grow<T extends Element>(element: T, by: number): T {
  if (by <= 0) return element;
  return {
    ...element,
    x: element.x - by,
    y: element.y - by,
    widthPx: element.widthPx + 2 * by,
    heightPx: element.heightPx + 2 * by,
  };
}

/**
 * Top-left positions to try for `element`: a grid from `inset` to the far
 * edge less `inset`, always including the far position itself, so a free
 * strip along the right or bottom edge is not missed between grid steps.
 */
function gridPositions(
  element: Element,
  geometry: LabelGeometry,
  inset: number,
): [number, number][] {
  const step = Math.max(4, Math.round(Math.min(geometry.widthPx, geometry.heightPx) / 40));
  const axis = (size: number, extent: number) => {
    const last = extent - inset - size;
    if (last < inset) return [];
    const values: number[] = [];
    for (let v = inset; v < last; v += step) values.push(v);
    values.push(last);
    return values;
  };
  const xs = axis(element.widthPx, geometry.widthPx);
  const ys = axis(element.heightPx, geometry.heightPx);
  const positions: [number, number][] = [];
  for (const y of ys) for (const x of xs) positions.push([x, y]);
  return positions;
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
  const geometry = documentGeometry(doc);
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
  const geometry = documentGeometry(doc);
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
  const geometry = documentGeometry(doc);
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

/** Clear space kept between a newly added element and the label's edge. */
export const SAFE_INSET_IN = 0.1;

/** An image is never shrunk so far that its long side is under this. */
const MIN_IMAGE_LONG_IN = 0.75;

/** Below this a barcode module is too thin to scan reliably (1 dot is 5 mil). */
const MIN_MODULE_PX = 2;

/**
 * Where a newly added element goes: text, a barcode, a shape or an image.
 *
 * On free space, at least SAFE_INSET_IN from the label's edge (thermal
 * printers drift, and ink at the very edge is the first to go), nearest to
 * where it was created. When nothing at its own size fits, it is tried
 * smaller, but never past what still reads or scans: text gets narrower, a
 * barcode keeps modules at least two dots wide, an image keeps its long side
 * at least three quarters of an inch. Past that, it keeps the size it came in
 * at and goes where it covers the least of what is already there -- on a
 * label with no room at all, centred -- selected, for the user to move.
 * Outlined frames count only as their outline, so a new element may go inside
 * one.
 *
 * Reported: a logo added to the shipping label covered its barcode, and a
 * barcode added to the name badge covered {name}.
 */
export function placeNew<T extends Element>(doc: LabelDocument, element: T): T {
  const geometry = documentGeometry(doc);
  const inset = (el: Element) => safeInset(doc, el, geometry);

  const asIs = nearestFree(doc, element, geometry, inset(element), true);
  if (asIs) return asIs;
  for (const smaller of smallerVersions(doc, element)) {
    const spot = nearestFree(doc, smaller, geometry, inset(smaller), true);
    if (spot) return spot;
  }
  // An image keeps the size it came in at rather than becoming a sliver.
  return leastCovered(doc, element, geometry, inset(element)) ?? cascade(doc, element, geometry);
}

/** SAFE_INSET_IN in device pixels, or 0 when the element is too big to keep it. */
function safeInset(doc: LabelDocument, element: Element, geometry: LabelGeometry): number {
  const inset = Math.round(doc.dpi * SAFE_INSET_IN);
  const fits =
    element.widthPx + 2 * inset <= geometry.widthPx &&
    element.heightPx + 2 * inset <= geometry.heightPx;
  return fits ? inset : 0;
}

/** Ever smaller, still usable versions of `element`, largest first. */
function* smallerVersions<T extends Element>(doc: LabelDocument, element: T): Generator<T> {
  for (let scale = SHRINK_STEP; scale >= 0.3; scale *= SHRINK_STEP) {
    if (isTextElement(element)) {
      // Narrower only: the type and its line height stay as they are.
      if (scale < 0.4) return;
      yield resized(element, element.widthPx * scale, element.heightPx);
      continue;
    }
    const smaller = resized(element, element.widthPx * scale, element.heightPx * scale);
    if (isImageElement(element)) {
      const longest = Math.max(smaller.widthPx, smaller.heightPx);
      if (longest < doc.dpi * MIN_IMAGE_LONG_IN) return;
    } else if (isBarcodeElement(smaller)) {
      const result = placeBarcode(smaller);
      if (!result.ok || result.placement.layout.moduleSizePx < MIN_MODULE_PX) return;
    } else if (scale < 0.5) {
      return;
    }
    yield smaller;
  }
}

/** `element` at a new size, about its own centre. */
function resized<T extends Element>(element: T, width: number, height: number): T {
  const widthPx = Math.max(1, Math.round(width));
  const heightPx = Math.max(1, Math.round(height));
  return {
    ...element,
    widthPx,
    heightPx,
    x: Math.round(element.x + (element.widthPx - widthPx) / 2),
    y: Math.round(element.y + (element.heightPx - heightPx) / 2),
  };
}

/**
 * The position on the label (inside the inset) where `element` covers the
 * least area of the other elements, nearest the intended spot among equals.
 * Null when it does not fit inside the inset anywhere.
 */
function leastCovered<T extends Element>(
  doc: LabelDocument,
  element: T,
  geometry: LabelGeometry,
  inset: number,
): T | null {
  const others = obstacles(doc, element, true);
  let best: T | null = null;
  let bestCover = Infinity;
  let bestDistance = Infinity;
  // The intended spot first, so a tie leaves the element where it was made.
  const positions = [[element.x, element.y], ...gridPositions(element, geometry, inset)];
  for (const [x, y] of positions as [number, number][]) {
    const candidate = at(element, x, y);
    if (isOutOfBounds(grow(candidate, inset), geometry)) continue;
    const box = boundingBox(candidate);
    let cover = 0;
    for (const other of others) cover += overlapArea(box, other);
    const distance = (x - element.x) ** 2 + (y - element.y) ** 2;
    if (cover > bestCover || (cover === bestCover && distance >= bestDistance)) continue;
    best = candidate;
    bestCover = cover;
    bestDistance = distance;
  }
  return best;
}

function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * A default-size shape centred on `point` (label pixels), for a click with a
 * shape tool rather than a drag: WCAG 2.5.7 asks that drawing not need a drag.
 * Null for the pen, whose stroke is the drag itself (the criterion's
 * "essential" exception) -- a click there places nothing.
 */
export function shapeAt(
  doc: LabelDocument,
  kind: ShapeKind,
  point: { x: number; y: number },
): ShapeElement | null {
  if (kind === "freehand") return null;
  return placeAt(doc, createShapeElement(doc, kind), point);
}
