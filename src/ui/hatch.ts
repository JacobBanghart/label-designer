/**
 * The diagonal hatch an unencodable barcode is drawn with, clipped to its box.
 *
 * The lines used to run past the box and rely on a Konva clip to hide the
 * overhang. Konva's bounding-box measurement ignores clips, so the Transformer
 * sized itself to the unclipped lines -- about 1.6 times the element's width on
 * a typical barcode -- and the selection box no longer matched the element.
 * Clipping the geometry itself keeps every line inside the box.
 */

/** One line, as Konva's flat [x1, y1, x2, y2]. */
export type Segment = [number, number, number, number];

/**
 * Lines rising left to right at 45 degrees, `spacing` apart along the bottom
 * edge, each cut to the `width` x `height` box.
 */
export function hatchSegments(width: number, height: number, spacing: number): Segment[] {
  const segments: Segment[] = [];
  if (width <= 0 || height <= 0 || spacing <= 0) return segments;

  // Line k runs from (offset, height) up to (offset + height, 0): y = height - (x - offset).
  for (let offset = -height; offset < width; offset += spacing) {
    const from = Math.max(offset, 0);
    const to = Math.min(offset + height, width);
    if (to <= from) continue;
    segments.push([from, height - (from - offset), to, height - (to - offset)]);
  }
  return segments;
}

/** A rectangle in label coordinates. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The same 45-degree hatch, but on one lattice for the whole label (lines
 * where x + y is a multiple of `spacing`), cut to `box` and in label
 * coordinates. Boxes that meet -- a label's side bands and end bands -- then
 * hatch as one continuous pattern instead of each starting its own.
 */
export function latticeHatch(box: Box, spacing: number): Segment[] {
  const segments: Segment[] = [];
  const { x, y, width, height } = box;
  if (width <= 0 || height <= 0 || spacing <= 0) return segments;
  for (
    let sum = Math.ceil((x + y) / spacing) * spacing;
    sum <= x + width + y + height;
    sum += spacing
  ) {
    // Along x + y = sum, inside the box: y falls as x rises.
    const from = Math.max(x, sum - (y + height));
    const to = Math.min(x + width, sum - y);
    if (to <= from) continue;
    segments.push([from, sum - from, to, sum - to]);
  }
  return segments;
}

/**
 * The bands a printer never reaches, as boxes that tile them without
 * overlapping: the side bands full height, the end bands between them.
 */
export function unprintableBands(
  widthPx: number,
  heightPx: number,
  bandX: number,
  bandY: number,
): Box[] {
  const boxes: Box[] = [];
  if (bandX > 0) {
    boxes.push({ x: 0, y: 0, width: bandX, height: heightPx });
    boxes.push({ x: widthPx - bandX, y: 0, width: bandX, height: heightPx });
  }
  if (bandY > 0) {
    const inner = widthPx - 2 * bandX;
    boxes.push({ x: bandX, y: 0, width: inner, height: bandY });
    boxes.push({ x: bandX, y: heightPx - bandY, width: inner, height: bandY });
  }
  return boxes.filter((b) => b.width > 0 && b.height > 0);
}
