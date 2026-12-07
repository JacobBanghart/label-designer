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
