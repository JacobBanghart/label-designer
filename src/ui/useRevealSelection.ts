/**
 * Pan the zoomed-in canvas so the selection stays in view when the stage
 * shrinks under it: the phone's bottom sheet rising, the on-screen keyboard
 * opening. The rule and its geometry are in revealSelection.ts.
 */

import { useLayoutEffect, useRef, type RefObject } from "react";

import type { Element } from "../core/document.ts";
import { boundingBox } from "../editor/snapping.ts";
import { panAfterResize, type Margins, type Size, type View } from "./revealSelection.ts";

/** Air between the selection and the stage's edges. */
const EDGE_PX = 16;
/** Above, room for the rotate handle that sits over a selected element. */
const TOP_PX = 48;

/** The union of the elements' rotated boxes, in label device pixels. */
function selectionBox(elements: readonly Element[]) {
  if (elements.length === 0) return null;
  const boxes = elements.map(boundingBox);
  return {
    left: Math.min(...boxes.map((b) => b.left)),
    top: Math.min(...boxes.map((b) => b.top)),
    right: Math.max(...boxes.map((b) => b.right)),
    bottom: Math.max(...boxes.map((b) => b.bottom)),
  };
}

/**
 * On a phone the zoom controls float over the bottom of the stage; a
 * selection tucked under them is as hidden as one under the sheet.
 */
function margins(stage: HTMLElement | null): Margins {
  let bottom = EDGE_PX;
  const zoom = stage?.querySelector<HTMLElement>(".zoom-controls");
  const canvas = stage?.querySelector<HTMLElement>(".stage-canvas");
  if (zoom && canvas) {
    const overlap = canvas.getBoundingClientRect().bottom - zoom.getBoundingClientRect().top;
    if (overlap > 0) bottom += overlap;
  }
  return { top: TOP_PX, right: EDGE_PX, bottom, left: EDGE_PX };
}

export function useRevealSelection(options: {
  stageRef: RefObject<HTMLElement | null>;
  selected: readonly Element[];
  label: Size;
  stage: Size;
  scale: number;
  pan: { x: number; y: number };
  /** Fitted, the whole label re-fits as the stage shrinks: nothing to do. */
  fitted: boolean;
  setPan: (update: (pan: { x: number; y: number }) => { x: number; y: number }) => void;
}) {
  const { stageRef, selected, label, stage, scale, pan, fitted, setPan } = options;
  const previous = useRef<View | null>(null);

  // Every render, so `previous` is always the view the user last saw: a pan
  // they made is taken as given, never measured against an older view.
  useLayoutEffect(() => {
    const before = previous.current;
    const after: View = { stage, scale, pan };
    previous.current = after;
    if (!before || fitted) return;
    if (before.stage.width === stage.width && before.stage.height === stage.height) return;
    const shift = panAfterResize(
      selectionBox(selected),
      label,
      before,
      after,
      margins(stageRef.current),
    );
    if (shift) setPan((current) => ({ x: current.x + shift.x, y: current.y + shift.y }));
  });
}
