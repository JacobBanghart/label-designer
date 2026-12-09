/**
 * Align and distribute a selection.
 *
 * All of it works on AXIS-ALIGNED BOUNDING BOXES for the same reason snapping
 * does: people align what they can see, and a rotated element's stored box is
 * not where it visually sits.
 */

import type { Element, LabelDocument } from "../core/document.ts";
import { documentGeometry } from "../core/label.ts";
import { boundingBox } from "./snapping.ts";

export type AlignEdge = "left" | "centreX" | "right" | "top" | "centreY" | "bottom";
export type DistributeAxis = "horizontal" | "vertical";

function moveBy(element: Element, dx: number, dy: number): Element {
  return { ...element, x: Math.round(element.x + dx), y: Math.round(element.y + dy) };
}

/**
 * Align the selection to a shared edge.
 *
 * With two or more elements the target is the extreme of the selection itself
 * (leftmost left edge, and so on). With exactly ONE element there is nothing to
 * align to, so the label is used instead -- which is what people mean by
 * "centre this on the label".
 */
export function alignElements(
  doc: LabelDocument,
  ids: readonly string[],
  edge: AlignEdge,
): LabelDocument {
  const selected = doc.elements.filter((el) => ids.includes(el.id));
  if (selected.length === 0) return doc;

  const boxes = selected.map(boundingBox);
  const geometry = documentGeometry(doc);

  let target: number;
  if (selected.length === 1) {
    switch (edge) {
      case "left":
      case "top":
        target = 0;
        break;
      case "right":
        target = geometry.widthPx;
        break;
      case "bottom":
        target = geometry.heightPx;
        break;
      case "centreX":
        target = geometry.widthPx / 2;
        break;
      case "centreY":
        target = geometry.heightPx / 2;
        break;
    }
  } else {
    switch (edge) {
      case "left":
        target = Math.min(...boxes.map((b) => b.left));
        break;
      case "right":
        target = Math.max(...boxes.map((b) => b.right));
        break;
      case "top":
        target = Math.min(...boxes.map((b) => b.top));
        break;
      case "bottom":
        target = Math.max(...boxes.map((b) => b.bottom));
        break;
      case "centreX":
        target =
          (Math.min(...boxes.map((b) => b.left)) + Math.max(...boxes.map((b) => b.right))) / 2;
        break;
      case "centreY":
        target =
          (Math.min(...boxes.map((b) => b.top)) + Math.max(...boxes.map((b) => b.bottom))) / 2;
        break;
    }
  }

  const horizontal = edge === "left" || edge === "centreX" || edge === "right";

  return {
    ...doc,
    elements: doc.elements.map((element) => {
      if (!ids.includes(element.id)) return element;
      const box = boundingBox(element);
      const from =
        edge === "left"
          ? box.left
          : edge === "right"
            ? box.right
            : edge === "top"
              ? box.top
              : edge === "bottom"
                ? box.bottom
                : edge === "centreX"
                  ? box.centreX
                  : box.centreY;

      const delta = target - from;
      return horizontal ? moveBy(element, delta, 0) : moveBy(element, 0, delta);
    }),
  };
}

/**
 * Space the selection evenly between its outermost members.
 *
 * Distributes by CENTRE rather than by gap: gap-based spacing looks wrong when
 * elements differ a lot in size, which on a label they usually do. The two
 * extremes stay put; everything between them moves.
 *
 * Needs at least three elements -- with two there is nothing to distribute.
 */
export function distributeElements(
  doc: LabelDocument,
  ids: readonly string[],
  axis: DistributeAxis,
): LabelDocument {
  const selected = doc.elements.filter((el) => ids.includes(el.id));
  if (selected.length < 3) return doc;

  const horizontal = axis === "horizontal";
  const withCentres = selected
    .map((element) => {
      const box = boundingBox(element);
      return { element, centre: horizontal ? box.centreX : box.centreY };
    })
    .sort((a, b) => a.centre - b.centre);

  const first = withCentres[0]!;
  const last = withCentres[withCentres.length - 1]!;
  const step = (last.centre - first.centre) / (withCentres.length - 1);

  const deltas = new Map<string, number>();
  withCentres.forEach(({ element, centre }, index) => {
    if (index === 0 || index === withCentres.length - 1) return;
    deltas.set(element.id, first.centre + step * index - centre);
  });

  return {
    ...doc,
    elements: doc.elements.map((element) => {
      const delta = deltas.get(element.id);
      if (delta === undefined) return element;
      return horizontal ? moveBy(element, delta, 0) : moveBy(element, 0, delta);
    }),
  };
}

/*
 * ---------------------------------------------------------------------------
 * Align to the label.
 * ---------------------------------------------------------------------------
 */

/**
 * Clear space kept between an edge snap and the die-cut: 1/16 in, about 1.6 mm.
 *
 * Label stock wanders sideways in the printer by around a millimetre, and
 * most heads cannot reach the very edge, so ink placed flush against it is
 * the ink that goes missing. The centre buttons are unaffected.
 */
export const SAFE_MARGIN_IN = 1 / 16;

export interface SafeArea {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The rectangle edge snaps aim for, in device pixels.
 *
 * The label inset by SAFE_MARGIN_IN, and further where the stock's shape
 * removes the corners: on round stock the largest centred square inside the
 * circle (as clampIntoBounds uses), on rounded-corner stock the point where
 * each corner arc meets its diagonal, so a box pushed into a corner stays on
 * the label; on receipt paper, inside the bands the printhead never reaches.
 */
export function labelSafeArea(doc: LabelDocument): SafeArea {
  const geometry = documentGeometry(doc);
  const margin = Math.round(SAFE_MARGIN_IN * geometry.dpi);
  let insetX = 0;
  let insetY = 0;
  if (geometry.shape === "round") {
    insetX = (geometry.widthPx * (1 - 1 / Math.SQRT2)) / 2;
    insetY = (geometry.heightPx * (1 - 1 / Math.SQRT2)) / 2;
  } else if (geometry.cornerRadiusPx > 0) {
    insetX = insetY = geometry.cornerRadiusPx * (1 - 1 / Math.SQRT2);
  }
  // Receipt paper: the margin is measured from where the printhead stops.
  insetX += geometry.unprintableXPx;
  insetY += geometry.unprintableYPx;
  return {
    left: Math.ceil(insetX + margin),
    top: Math.ceil(insetY + margin),
    right: Math.floor(geometry.widthPx - insetX - margin),
    bottom: Math.floor(geometry.heightPx - insetY - margin),
  };
}

/**
 * Move the selection, as one group, onto the label: centred on it, or against
 * one edge of its safe area. One element or many -- several keep their
 * arrangement and move together, which is what "centre this on the label"
 * means for a block of text and its barcode. Returns `doc` itself when nothing
 * would move.
 */
export function alignToLabel(
  doc: LabelDocument,
  ids: readonly string[],
  edge: AlignEdge,
): LabelDocument {
  const selected = doc.elements.filter((el) => ids.includes(el.id));
  if (selected.length === 0) return doc;

  const boxes = selected.map(boundingBox);
  const group = {
    left: Math.min(...boxes.map((b) => b.left)),
    right: Math.max(...boxes.map((b) => b.right)),
    top: Math.min(...boxes.map((b) => b.top)),
    bottom: Math.max(...boxes.map((b) => b.bottom)),
  };
  const geometry = documentGeometry(doc);
  const safe = labelSafeArea(doc);

  let dx = 0;
  let dy = 0;
  switch (edge) {
    case "left":
      dx = safe.left - group.left;
      break;
    case "right":
      dx = safe.right - group.right;
      break;
    case "centreX":
      dx = geometry.widthPx / 2 - (group.left + group.right) / 2;
      break;
    case "top":
      dy = safe.top - group.top;
      break;
    case "bottom":
      dy = safe.bottom - group.bottom;
      break;
    case "centreY":
      dy = geometry.heightPx / 2 - (group.top + group.bottom) / 2;
      break;
  }
  dx = Math.round(dx);
  dy = Math.round(dy);
  if (dx === 0 && dy === 0) return doc;

  return {
    ...doc,
    elements: doc.elements.map((element) =>
      ids.includes(element.id) ? moveBy(element, dx, dy) : element,
    ),
  };
}
