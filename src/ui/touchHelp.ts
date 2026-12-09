/**
 * The touch gestures, for the help dialog on a touch screen.
 *
 * The keyboard list says nothing to someone holding a phone, and the gestures
 * (long-press to add to the selection, a drag on empty space to pan) have no
 * other on-screen trace. Kept in step with touchStartMode and LabelCanvas.
 */

import { canvas } from "../i18n/en/canvas.ts";

/** The ids in src/i18n/en/canvas.ts: canvas.gesture.<id>.gesture and .action. */
export type GestureId = {
  [K in keyof typeof canvas]: K extends `canvas.gesture.${infer Id}.gesture` ? Id : never;
}[keyof typeof canvas];

export interface Gesture {
  id: GestureId;
  /** English; the help dialog shows the translation. */
  gesture: string;
  action: string;
}

const IDS: readonly GestureId[] = [
  "tapElement",
  "doubleTapText",
  "dragElement",
  "dragHandle",
  "longPress",
  "dragEmpty",
  "pinch",
  "drawShape",
];

export const TOUCH_GESTURES: readonly Gesture[] = IDS.map((id) => ({
  id,
  gesture: canvas[`canvas.gesture.${id}.gesture`],
  action: canvas[`canvas.gesture.${id}.action`],
}));
