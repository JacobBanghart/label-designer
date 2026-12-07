/**
 * Snapping box-local points onto whole device pixels.
 *
 * Every element rotates about its centre, and a centre is often at a half
 * pixel (an odd width, or a 90-degree turn of a box whose width and height
 * differ by an odd amount). Anything drawn at a whole-number offset from a
 * half-pixel centre lands half on one pixel and half on the next; the 1-bit
 * threshold then burns both. That is how a 3-dot barcode bar printed 4 dots
 * wide and every 3-dot space printed 2.
 *
 * For the four right-angle rotations, whole-pixel offsets in the box stay
 * whole-pixel offsets on the label, so one snapped origin makes every edge
 * drawn from it crisp. Other angles cannot be crisp at all, and are left
 * alone.
 */

import type { ElementBase } from "./document.ts";

/** The rotation as 0, 90, 180 or 270 if it is a right angle, else null. */
export function rightAngle(rotation: number): 0 | 90 | 180 | 270 | null {
  const r = ((rotation % 360) + 360) % 360;
  return r === 0 || r === 90 || r === 180 || r === 270 ? r : null;
}

/** Exact cos/sin for right angles, so no floating-point drift creeps in. */
function trig(angle: 0 | 90 | 180 | 270): [cos: number, sin: number] {
  switch (angle) {
    case 0:
      return [1, 0];
    case 90:
      return [0, 1];
    case 180:
      return [-1, 0];
    case 270:
      return [0, -1];
  }
}

/**
 * The box-local point nearest (`x`, `y`) -- relative to the box's top-left,
 * before rotation -- that lands on a whole device pixel on the label.
 *
 * Both the editor and the rasterizer place a barcode with this, so the symbol
 * the canvas shows is the one that prints, dot for dot.
 */
export function snapToDevicePixel(
  el: Pick<ElementBase, "x" | "y" | "widthPx" | "heightPx" | "rotation">,
  x: number,
  y: number,
): { x: number; y: number } {
  const angle = rightAngle(el.rotation);
  if (angle === null) return { x, y };
  const [cos, sin] = trig(angle);

  const halfW = el.widthPx / 2;
  const halfH = el.heightPx / 2;
  const cx = el.x + halfW;
  const cy = el.y + halfH;

  // Local (relative to centre) -> label, rotating clockwise in y-down space.
  const lx = x - halfW;
  const ly = y - halfH;
  const labelX = Math.round(cx + lx * cos - ly * sin);
  const labelY = Math.round(cy + lx * sin + ly * cos);

  // And back, with the inverse rotation.
  const dx = labelX - cx;
  const dy = labelY - cy;
  return { x: halfW + dx * cos + dy * sin, y: halfH - dx * sin + dy * cos };
}
