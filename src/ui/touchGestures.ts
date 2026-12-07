/**
 * Touch gesture math for the canvas, kept free of Konva and React so it can be
 * tested on its own.
 *
 * Coordinates come in two kinds here, and every function says which it takes:
 * SCREEN points are CSS pixels relative to the stage container; LABEL points
 * are device pixels on the label, the space the document lives in.
 */

import type { EditorAction } from "../editor/store.ts";
import type { ShapeKind } from "../editor/operations.ts";

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/**
 * How far a finger may wander, in screen pixels, and still count as a tap.
 *
 * A fingertip is never still: without some slack every tap turns into a tiny
 * drag, nudging the element it was meant to select.
 */
export const TAP_SLOP_PX = 10;

/** How long a still finger must stay down before it counts as a long-press. */
export const LONG_PRESS_MS = 500;

/** The same bounds the zoom buttons use. */
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 8;

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Whether a finger has moved far enough from where it landed to be a drag. */
export function movedBeyondSlop(start: Point, current: Point, slop = TAP_SLOP_PX): boolean {
  return distance(start, current) > slop;
}

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/**
 * The zoom a pinch has reached: the starting zoom scaled by how far the
 * fingers have spread or closed.
 *
 * Absolute rather than incremental -- computed from the gesture's start every
 * time -- so dropped or coalesced touchmove events cannot drift the result.
 */
export function pinchZoom(startZoom: number, startDistance: number, currentDistance: number) {
  if (startDistance <= 0) return clampZoom(startZoom);
  return clampZoom(startZoom * (currentDistance / startDistance));
}

/**
 * The label point under a screen point.
 *
 * `offset` is where the label sits in the stage, in label pixels -- the
 * offsetX/offsetY the canvas already receives.
 */
export function screenToLabel(screen: Point, scale: number, offset: Point): Point {
  return { x: screen.x / scale - offset.x, y: screen.y / scale - offset.y };
}

/**
 * The pan (screen px) that puts `label` point under `screen` point at `scale`.
 *
 * The inverse of how App places the label: centred in the stage, then shifted
 * by the pan. Pinning the point the fingers started on to their current
 * midpoint gives pinch-zoom and two-finger pan in one formula.
 */
export function panToPin(
  label: Point,
  screen: Point,
  scale: number,
  stage: Size,
  labelSize: Size,
): Point {
  return {
    x: screen.x - label.x * scale - (stage.width - labelSize.width * scale) / 2,
    y: screen.y - label.y * scale - (stage.height - labelSize.height * scale) / 2,
  };
}

/**
 * Where a label point lands on screen for a given pan. The forward version of
 * panToPin, matching App's offset formula.
 */
export function labelToScreen(
  label: Point,
  scale: number,
  pan: Point,
  stage: Size,
  labelSize: Size,
): Point {
  const offsetX = (stage.width / scale - labelSize.width) / 2 + pan.x / scale;
  const offsetY = (stage.height / scale - labelSize.height) / 2 + pan.y / scale;
  return { x: (label.x + offsetX) * scale, y: (label.y + offsetY) * scale };
}

/**
 * What a touch that has just landed is going to do.
 *
 * - two or more fingers: pinch (zoom and pan together);
 * - a draw tool is active: draw, wherever the finger lands;
 * - on an element: Konva's own tap and drag handle it;
 * - on empty space with "select multiple" on: rubber-band select;
 * - on empty space otherwise: pan, since a finger has no right button.
 */
export type TouchMode = "pinch" | "draw" | "element" | "marquee" | "pan";

export function touchStartMode(options: {
  touches: number;
  onElement: boolean;
  tool: ShapeKind | null;
  multiSelect: boolean;
}): TouchMode {
  if (options.touches >= 2) return "pinch";
  if (options.tool) return "draw";
  if (options.onElement) return "element";
  return options.multiSelect ? "marquee" : "pan";
}

/**
 * The selection change for pressing an element.
 *
 * Additive (shift, long-press, or "select multiple") toggles it in or out.
 * Otherwise pressing something already selected keeps the whole selection, so
 * a group can be dragged together; pressing anything else selects just it.
 */
export function selectionOnPress(
  id: string,
  selectedIds: readonly string[],
  additive: boolean,
): EditorAction {
  if (additive) return { type: "toggleSelect", id };
  if (selectedIds.includes(id)) return { type: "selectMany", ids: selectedIds };
  return { type: "select", id };
}

/** Every Transformer anchor, in Konva's names. */
const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;

/** A fingertip's target, in screen pixels (WCAG 2.5.5, Apple HIG). */
export const TOUCH_HIT_PX = 44;

/**
 * How long a selection's side must be on screen for the handle midway along
 * it: three fingertips, so the middle handle's target and the two corners'
 * never overlap, and a short line of text is not boxed in by handles.
 */
export const MID_HANDLE_ROOM_PX = 3 * TOUCH_HIT_PX;

/**
 * Which resize handles to show for a selection on a touch screen.
 *
 * Handles crowd a small box: on a line of text the side handles sat on top of
 * the corners and buried the content. A handle between two corners is only
 * shown when that side is MID_HANDLE_ROOM_PX long on screen. Corners always
 * stay, so every resize is still possible.
 */
export function touchAnchors(widthPx: number, heightPx: number): string[] {
  const anchors: string[] = [...CORNERS];
  if (widthPx >= MID_HANDLE_ROOM_PX) anchors.push("top-center", "bottom-center");
  if (heightPx >= MID_HANDLE_ROOM_PX) anchors.push("middle-left", "middle-right");
  return anchors;
}

/** The drawn size of a touch handle, in screen pixels. Its target is TOUCH_HIT_PX. */
export const TOUCH_HANDLE_MAX_PX = 16;
export const TOUCH_HANDLE_MIN_PX = 12;

/**
 * How big the touch handles are drawn, given the label's shorter side as it
 * appears on screen.
 *
 * Drawn fingertip-sized (24px), four of them covered a third of a 2x1 label on
 * a phone. They are drawn small now -- a twelfth of the label's shorter side,
 * 12 to 16px -- while what a finger can hit stays TOUCH_HIT_PX (touchHitRect).
 */
export function touchHandleSize(labelShortSidePx: number): number {
  const size = Math.round(labelShortSidePx / 12);
  return Math.min(TOUCH_HANDLE_MAX_PX, Math.max(TOUCH_HANDLE_MIN_PX, size));
}

/**
 * How far outside the selection the touch handles sit, in screen pixels, so
 * their targets reach only a little way into the content: a tap or double-tap
 * on a short line of text hits the text, not a handle.
 */
export const TOUCH_HANDLE_PADDING_PX = 10;

/**
 * The rotate handle's distance for Konva's rotateAnchorOffset on touch. Konva
 * measures it from the unpadded edge and then moves the knob `padding` back
 * in, while the top-centre handle sits `padding` out: the knobs end up
 * offset - 2 * padding apart. That is one full target, so the two targets
 * meet without overlapping.
 */
export const TOUCH_ROTATE_OFFSET_PX = TOUCH_HIT_PX + 2 * TOUCH_HANDLE_PADDING_PX;

/**
 * A touch handle's hit area, in the handle's own coordinates (its drawn square
 * runs from 0 to `size`): a TOUCH_HIT_PX square centred on it.
 */
export function touchHitRect(size: number): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const offset = (size - TOUCH_HIT_PX) / 2;
  return { x: offset, y: offset, width: TOUCH_HIT_PX, height: TOUCH_HIT_PX };
}
