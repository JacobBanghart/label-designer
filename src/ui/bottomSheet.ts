/**
 * The phone's sidebar as a bottom sheet: its snap points and when it moves.
 *
 * On a phone the panel sat under the canvas at a fixed 38% of the screen. That
 * left a tall label fitted at under a third of its size, and a panel too short
 * to show more than a field or two. As a sheet it rests at one of three
 * heights:
 *
 *  - peek: just its grab handle and the tabs, so the label gets the screen;
 *  - half: the inspector beside a still-visible label, the working height;
 *  - full: nearly the whole screen, for the Labels list or Printer settings,
 *    with a strip of the label left showing above it.
 *
 * Pure, so the arithmetic and the rules are tested without a browser. The
 * heights mirror the phone sheet rules in app.css; keep the two in step.
 */

import { t } from "../i18n/index.ts";

export type SheetSnap = "peek" | "half" | "full";

export const SNAPS: readonly SheetSnap[] = ["peek", "half", "full"];

/** The grab handle and the tab strip under it, in CSS px. */
export const PEEK_PX = 88;
/** The share of the app's body (below the toolbar) a half sheet takes. */
export const HALF_SHARE = 0.48;
/** What a full sheet leaves of the canvas above it, in CSS px. */
export const FULL_GAP_PX = 120;

/** A release faster than this (px per ms) is a flick: it goes the way it was thrown. */
export const FLICK_SPEED = 0.5;

export type SnapHeights = Record<SheetSnap, number>;

/** The sheet's height at each snap, for a body (everything under the toolbar) this tall. */
export function snapHeights(bodyHeight: number): SnapHeights {
  const peek = Math.min(PEEK_PX, bodyHeight);
  const full = Math.max(peek, bodyHeight - FULL_GAP_PX);
  const half = Math.min(full, Math.max(peek, Math.round(bodyHeight * HALF_SHARE)));
  return { peek, half, full };
}

/** A dragged height, kept between the lowest and highest snap. */
export function clampHeight(height: number, heights: SnapHeights): number {
  return Math.min(heights.full, Math.max(heights.peek, height));
}

/**
 * Where a released drag settles: the nearest snap, or for a flick (velocity in
 * px/ms, positive = upward), the next snap in the direction it was thrown.
 */
export function settleSnap(height: number, velocity: number, heights: SnapHeights): SheetSnap {
  if (Math.abs(velocity) >= FLICK_SPEED) {
    const ordered = SNAPS.filter((snap) =>
      velocity > 0 ? heights[snap] > height + 1 : heights[snap] < height - 1,
    );
    if (ordered.length > 0) return velocity > 0 ? ordered[0]! : ordered[ordered.length - 1]!;
  }
  let best: SheetSnap = "peek";
  for (const snap of SNAPS) {
    if (Math.abs(heights[snap] - height) < Math.abs(heights[best] - height)) best = snap;
  }
  return best;
}

/** One step up (+1) or down (-1), stopping at the ends: the handle's arrow keys. */
export function stepSnap(snap: SheetSnap, direction: 1 | -1): SheetSnap {
  const index = SNAPS.indexOf(snap) + direction;
  return SNAPS[Math.min(SNAPS.length - 1, Math.max(0, index))]!;
}

/** A tap on the handle: up a step, and from the top back down to a peek. */
export function cycleSnap(snap: SheetSnap): SheetSnap {
  return snap === "full" ? "peek" : stepSnap(snap, 1);
}

export interface SheetState {
  snap: SheetSnap;
  /**
   * The sheet rose by itself, for a selection, rather than by the person's
   * hand: clearing the selection lowers it again. A height chosen by hand stays.
   */
  auto: boolean;
}

export type SheetEvent =
  /** Something new was selected: its inspector needs room. */
  | { type: "selected" }
  /** The selection was cleared. */
  | { type: "cleared" }
  /** A tab was opened: its panel needs room. */
  | { type: "tab" }
  /** The handle was dragged, tapped or keyed to a snap. */
  | { type: "set"; snap: SheetSnap };

export function sheetReducer(state: SheetState, event: SheetEvent): SheetState {
  switch (event.type) {
    case "selected":
      return state.snap === "peek" ? { snap: "half", auto: true } : state;
    case "cleared":
      return state.auto && state.snap === "half" ? { snap: "peek", auto: false } : state;
    case "tab":
      // A selection pulling the panel back to Design is still the selection's
      // doing, so a sheet already up keeps its reason for being up.
      return state.snap === "peek" ? { snap: "half", auto: false } : state;
    case "set":
      return { snap: event.snap, auto: false };
  }
}

/** The handle's accessible name: what pressing it does. */
export function handleLabel(snap: SheetSnap): string {
  return t(snap === "full" ? "canvas.sheet.lower" : "canvas.sheet.raise");
}
