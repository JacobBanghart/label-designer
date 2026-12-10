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

/**
 * A shipping label's size, in inches, with room for a cut line drawn just
 * outside it. A block of print this size or smaller is taken to be one label.
 */
const LABEL_LONG_IN = 6.4;
const LABEL_SHORT_IN = 4.4;
/** The smallest print that still counts as a 4x6 label (A6 is 4.13 x 5.83). */
const LABEL_MIN_LONG_IN = 5.5;
const LABEL_MIN_SHORT_IN = 3.5;
/** White space at least this wide separates blocks of print. */
const BLOCK_GAP_IN = 0.08;

interface Block extends Rect {
  /** Dark pixels inside. */
  ink: number;
}

/**
 * Bounding box of the shipping label on a page, or of all the print when the
 * page doesn't hold one.
 *
 * Letter and A4 label PDFs often print more than the label: a second label
 * ("two per page"), cutting instructions beside it, or a receipt under it.
 * Boxing all of that would shrink the label to fit. So when the print is
 * bigger than a 4x6 label, the page is split into blocks along white gaps
 * and the blocks are regrouped into label-sized pieces; the piece with the
 * most ink wins, the first one in reading order on a tie. A label without an
 * outer frame splits into several blocks, and they regroup into one.
 *
 * Only a piece at least 3.5 x 5.5 inches counts, so other kinds of page keep
 * the old behaviour of importing everything on it. Labels printed edge to
 * edge leave no gap to split on; a block that is a grid of 4x6 cells gives
 * up its top-left cell (`firstTiledLabel`).
 */
export function labelBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  dpi: number,
  cut = 200,
): Rect | null {
  const all = contentBounds(data, width, height, cut);
  if (!all || fitsLabel(all, dpi)) return all;

  const ink = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p++) {
    const i = p * 4;
    if (data[i + 3] === 0) continue;
    const luminance = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (luminance < cut) ink[p] = 1;
  }
  const blocks = splitBlocks(ink, width, all, Math.round(BLOCK_GAP_IN * dpi));

  let best: Block | null = null;
  for (const seed of blocks) {
    // Print bigger than a label on its own may be labels printed edge to
    // edge, with no white between them to split on. Cut the first one out.
    const group = fitsLabel(seed, dpi)
      ? growGroup(seed, blocks, dpi)
      : firstTiledLabel(ink, width, seed, dpi);
    if (!group) continue;
    const short = Math.min(group.x1 - group.x0, group.y1 - group.y0) / dpi;
    const long = Math.max(group.x1 - group.x0, group.y1 - group.y0) / dpi;
    if (short < LABEL_MIN_SHORT_IN || long < LABEL_MIN_LONG_IN) continue;
    // Blocks are in reading order, so a tie keeps the earlier label.
    if (!best || group.ink > best.ink * 1.01) best = group;
  }
  if (!best) return all;
  return { x0: best.x0, y0: best.y0, x1: best.x1, y1: best.y1 };
}

/**
 * The top-left label of a block that is a grid of labels printed edge to
 * edge (two 4x6 labels side by side make an 8x6 block), or null when the
 * block isn't one. The grid is split evenly, so a frame line the labels
 * share is cut down its middle; anything past the cell's edge is left off.
 */
function firstTiledLabel(ink: Uint8Array, width: number, block: Rect, dpi: number): Block | null {
  const w = (block.x1 - block.x0) / dpi;
  const h = (block.y1 - block.y0) / dpi;
  for (const [labelW, labelH] of [
    [4, 6],
    [6, 4],
  ]) {
    const cols = Math.max(1, Math.round(w / labelW));
    const rows = Math.max(1, Math.round(h / labelH));
    if (cols * rows < 2) continue;
    const cell: Rect = {
      x0: block.x0,
      y0: block.y0,
      x1: block.x0 + Math.round((block.x1 - block.x0) / cols),
      y1: block.y0 + Math.round((block.y1 - block.y0) / rows),
    };
    const cellW = (cell.x1 - cell.x0) / dpi;
    const cellH = (cell.y1 - cell.y0) / dpi;
    if (!fitsLabel(cell, dpi)) continue;
    if (Math.min(cellW, cellH) < LABEL_MIN_SHORT_IN) continue;
    if (Math.max(cellW, cellH) < LABEL_MIN_LONG_IN) continue;
    const found = trim(ink, width, cell);
    if (found.ink > 0) return found;
  }
  return null;
}

/** Whether a rect, in pixels at `dpi`, is no bigger than a label either way round. */
function fitsLabel(rect: Rect, dpi: number): boolean {
  const w = (rect.x1 - rect.x0) / dpi;
  const h = (rect.y1 - rect.y0) / dpi;
  return Math.max(w, h) <= LABEL_LONG_IN && Math.min(w, h) <= LABEL_SHORT_IN;
}

function union(a: Rect, b: Rect): Rect {
  return {
    x0: Math.min(a.x0, b.x0),
    y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1),
    y1: Math.max(a.y1, b.y1),
  };
}

/**
 * Starting from `seed`, keep adding the block that grows the group least,
 * as long as the group still fits a label.
 */
function growGroup(seed: Block, blocks: Block[], dpi: number): Block {
  let group: Block = { ...seed };
  const left = blocks.filter((b) => b !== seed);
  for (;;) {
    let pick = -1;
    let pickArea = Infinity;
    for (let i = 0; i < left.length; i++) {
      const u = union(group, left[i]);
      if (!fitsLabel(u, dpi)) continue;
      const area = (u.x1 - u.x0) * (u.y1 - u.y0);
      if (area < pickArea) {
        pick = i;
        pickArea = area;
      }
    }
    if (pick < 0) return group;
    const [b] = left.splice(pick, 1);
    group = { ...union(group, b), ink: group.ink + b.ink };
  }
}

/**
 * Recursive XY cut: split `rect` along rows, then columns, of white at least
 * `gap` pixels wide, until no piece splits further. Each block is trimmed to
 * its print. Returned in reading order: top to bottom, then left to right.
 */
function splitBlocks(ink: Uint8Array, width: number, rect: Rect, gap: number): Block[] {
  const out: Block[] = [];
  const visit = (r: Rect, byRows: boolean, triedOther: boolean): void => {
    const lo = byRows ? r.y0 : r.x0;
    const hi = byRows ? r.y1 : r.x1;
    const filled = new Uint8Array(hi - lo);
    for (let y = r.y0; y < r.y1; y++) {
      const row = y * width;
      for (let x = r.x0; x < r.x1; x++) {
        if (ink[row + x]) filled[(byRows ? y : x) - lo] = 1;
      }
    }
    // Runs of print separated by at least `gap` blank lines.
    const runs: Array<[number, number]> = [];
    let start = -1;
    let blank = 0;
    for (let i = 0; i < filled.length; i++) {
      if (filled[i]) {
        if (start < 0) start = i;
        else if (blank >= gap) {
          runs.push([start, i - blank]);
          start = i;
        }
        blank = 0;
      } else if (start >= 0) blank++;
    }
    if (start >= 0) runs.push([start, filled.length - blank]);

    if (runs.length > 1) {
      for (const [a, b] of runs) {
        const piece = byRows
          ? { x0: r.x0, y0: lo + a, x1: r.x1, y1: lo + b }
          : { x0: lo + a, y0: r.y0, x1: lo + b, y1: r.y1 };
        visit(piece, !byRows, false);
      }
      return;
    }
    if (!triedOther) {
      visit(r, !byRows, true);
      return;
    }
    out.push(trim(ink, width, r));
  };
  visit(rect, true, false);
  return out;
}

/** Shrink a rect to the print inside it and count that print. */
function trim(ink: Uint8Array, width: number, r: Rect): Block {
  let x0 = r.x1;
  let y0 = r.y1;
  let x1 = r.x0;
  let y1 = r.y0;
  let count = 0;
  for (let y = r.y0; y < r.y1; y++) {
    const row = y * width;
    for (let x = r.x0; x < r.x1; x++) {
      if (!ink[row + x]) continue;
      count++;
      if (x < x0) x0 = x;
      if (x >= x1) x1 = x + 1;
      if (y < y0) y0 = y;
      if (y >= y1) y1 = y + 1;
    }
  }
  return { x0, y0, x1, y1, ink: count };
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
