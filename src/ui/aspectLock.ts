/**
 * Keeping an image's proportions while it is resized.
 *
 * Images used to stretch from every handle and from the Width field, which is
 * almost never wanted: a logo or a scanned label squashed by a stray drag. An
 * image's aspect ratio is now locked by default, from the corner and the edge
 * handles and from typed sizes; holding Shift while dragging unlocks it for
 * that drag, and the lock button beside Width/Height turns it off for good.
 *
 * One preference for every image, per browser, like the display unit: it is a
 * way of working, not part of any label. Shapes and text are unaffected.
 */

import { useCallback, useSyncExternalStore } from "react";

import { readFlag } from "./usePersistentFlag.ts";

const KEY = "label-designer:image-aspect-lock";

const listeners = new Set<() => void>();
let locked = readFlag(KEY, true);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Shared by the canvas and the inspector, so flipping it in one moves both. */
export function useAspectLock(): [boolean, (next: boolean) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => locked,
    () => true,
  );
  const set = useCallback((next: boolean) => {
    locked = next;
    try {
      localStorage.setItem(KEY, next ? "1" : "0");
    } catch {
      // A lost preference is not worth surfacing.
    }
    for (const listener of listeners) listener();
  }, []);
  return [value, set];
}

/** A Transformer box: top-left corner, size, and rotation in RADIANS. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

/**
 * The box an edge-handle drag should produce with the aspect ratio locked.
 *
 * Konva's keepRatio only governs the corner handles; an edge handle always
 * stretches. Here the dragged dimension sets the other one, and the other one
 * grows evenly about the box's centre line -- the way design tools treat an
 * edge drag on a locked object. Corner handles (and anything else) pass
 * through untouched.
 */
export function lockEdgeResize(oldBox: Box, newBox: Box, anchor: string | null): Box {
  if (oldBox.width <= 0 || oldBox.height <= 0) return newBox;
  const cos = Math.cos(newBox.rotation);
  const sin = Math.sin(newBox.rotation);

  if (anchor === "middle-left" || anchor === "middle-right") {
    const height = newBox.width * (oldBox.height / oldBox.width);
    const grow = height - newBox.height;
    // Move the top-left corner back along the box's own y axis by half the growth.
    return {
      ...newBox,
      x: newBox.x + (sin * grow) / 2,
      y: newBox.y - (cos * grow) / 2,
      height,
    };
  }
  if (anchor === "top-center" || anchor === "bottom-center") {
    const width = newBox.height * (oldBox.width / oldBox.height);
    const grow = width - newBox.width;
    return {
      ...newBox,
      x: newBox.x - (cos * grow) / 2,
      y: newBox.y - (sin * grow) / 2,
      width,
    };
  }
  return newBox;
}

/**
 * A typed width or height with the other dimension following, for the
 * inspector's locked fields. Never below one device pixel either way.
 */
export function proportionalSize(
  current: { widthPx: number; heightPx: number },
  change: { widthPx: number } | { heightPx: number },
): { widthPx: number; heightPx: number } {
  const { widthPx: w, heightPx: h } = current;
  if ("widthPx" in change) {
    const widthPx = Math.max(1, change.widthPx);
    return { widthPx, heightPx: Math.max(1, Math.round((widthPx * h) / Math.max(1, w))) };
  }
  const heightPx = Math.max(1, change.heightPx);
  return { widthPx: Math.max(1, Math.round((heightPx * w) / Math.max(1, h))), heightPx };
}
