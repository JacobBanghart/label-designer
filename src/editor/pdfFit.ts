/**
 * Geometry for fitting a PDF page onto a label.
 *
 * The motivating case is a shipping label bought elsewhere (Pirate Ship,
 * Shopify, a carrier site) and delivered as a PDF: often a 4x6 page, sometimes
 * a letter page with the label in one corner, sometimes landscape. Importing it
 * means finding the printed content, turning it to match the label's
 * orientation, and scaling it to fill the label.
 *
 * Kept free of pdf.js and the DOM so it can be tested directly.
 */

/** An axis-aligned rectangle; `x1`/`y1` are exclusive. */
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Bounding box of every pixel darker than `cut` in an RGBA buffer, or null for
 * a blank page.
 *
 * The cut is deliberately well below white: anti-aliased page edges and faint
 * scanner noise sit just under 255 and would otherwise stretch the box to the
 * whole page.
 */
export function contentBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cut = 200,
): Rect | null {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      const i = row + x * 4;
      // Transparent pixels are paper, whatever their RGB.
      if (data[i + 3] === 0) continue;
      const luminance = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (luminance >= cut) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  return { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

/** Grow a rect by `pad` on every side, clamped to a `width` x `height` area. */
export function padRect(rect: Rect, pad: number, width: number, height: number): Rect {
  return {
    x0: Math.max(0, rect.x0 - pad),
    y0: Math.max(0, rect.y0 - pad),
    x1: Math.min(width, rect.x1 + pad),
    y1: Math.min(height, rect.y1 + pad),
  };
}

/** Multiply every edge of a rect by `factor`. */
export function scaleRect(rect: Rect, factor: number): Rect {
  return {
    x0: rect.x0 * factor,
    y0: rect.y0 * factor,
    x1: rect.x1 * factor,
    y1: rect.y1 * factor,
  };
}

/**
 * Where a rect lands after the page is turned 90 degrees clockwise.
 *
 * `pageHeight` is the height of the page before turning. The page's top-left
 * corner ends up at its top-right, so a point (x, y) maps to
 * (pageHeight - y, x).
 */
export function rotateRectClockwise(rect: Rect, pageHeight: number): Rect {
  return {
    x0: pageHeight - rect.y1,
    y0: rect.x0,
    x1: pageHeight - rect.y0,
    y1: rect.x1,
  };
}

/**
 * Whether turning content 90 degrees lets it print noticeably larger.
 *
 * Compares the scale each orientation achieves inside the label rather than
 * just matching portrait to portrait: near-square content gains nothing from
 * turning, and should keep its reading direction.
 */
export function wantsRotation(
  contentWidth: number,
  contentHeight: number,
  labelWidth: number,
  labelHeight: number,
): boolean {
  const upright = Math.min(labelWidth / contentWidth, labelHeight / contentHeight);
  const turned = Math.min(labelWidth / contentHeight, labelHeight / contentWidth);
  return turned > upright * 1.05;
}

/**
 * Largest whole-pixel size with the content's aspect ratio that fits the box.
 *
 * Unlike `fitWithin` for photos, this scales up as well as down: a PDF is
 * vector, so it is re-rendered at the target size rather than stretched.
 */
export function fitContain(
  width: number,
  height: number,
  boxWidth: number,
  boxHeight: number,
): { width: number; height: number } {
  const scale = Math.min(boxWidth / width, boxHeight / height);
  return {
    width: Math.max(1, Math.min(boxWidth, Math.round(width * scale))),
    height: Math.max(1, Math.min(boxHeight, Math.round(height * scale))),
  };
}
