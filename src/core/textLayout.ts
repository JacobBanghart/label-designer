/**
 * Text layout, shared by the editor canvas, the rasterizer, and merge
 * validation.
 *
 * Lives in core for the same reason the barcode layout does: the editor and
 * the rasterizer used to lay text out separately -- Konva's Text node on
 * screen, a hand-written loop in the rasterizer -- and they disagreed. The
 * editor centred each line in its 1.2em line box using the font's ascent and
 * descent; the rasterizer drew from the em-box top. On a 100px name that put
 * the editor's text ~17px lower than the print, and the editor dropped lines
 * that did not fit while the rasterizer printed them over whatever was below.
 * Now both draw from the one layout computed here, with the one draw routine
 * below, so they cannot drift again.
 *
 * Overflow policy -- what happens when the text is taller than its box:
 *
 *   Both the editor and the print CLIP to the element's box, and draw every
 *   line whose line box starts inside it. A line that only partly fits shows
 *   its top half, cut at the box edge.
 *
 *   Why not print the overflow (the old rasterizer)? It burns text over the
 *   elements below, which the editor never showed -- the worst kind of
 *   surprise, discovered on the roll. Why not drop whole lines (the old
 *   editor)? A dropped line leaves a label that looks complete: "Alexandria"
 *   reads as a whole name when "Montgomery-Smithson" was silently lost. A
 *   visibly cut line says "something is missing" on the canvas and on the
 *   label alike, and the element is also flagged with an overflow warning.
 *   "Shrink to fit" is the fix the warning offers.
 *
 *   An auto-height box (`autoHeight`, the default for new text) has no
 *   overflow: the box grows downward to hold every line. The editor keeps the
 *   stored height equal to the text's; layout grows the box too, so a merge
 *   record longer than the one previewed prints whole rather than cut.
 */

import type { TextElement } from "./document.ts";
import { cssFontFamily } from "./fonts.ts";

/** Line spacing as a multiple of the font size. */
export const LINE_HEIGHT = 1.2;

/** Shrink to fit never goes below this (about 2.8pt at 203 DPI). */
export const MIN_FIT_FONT_PX = 8;

/** Tolerance for "fits", so a box sized to exactly N lines counts as fitting. */
const FIT_EPSILON = 0.5;

/** What layout needs from a 2D context: width and vertical font metrics. */
export interface TextMeasureContext {
  font: string;
  measureText(text: string): {
    width: number;
    fontBoundingBoxAscent?: number;
    fontBoundingBoxDescent?: number;
  };
}

export interface TextLine {
  text: string;
  /** Anchor x for the line's alignment, relative to the box's left edge. */
  x: number;
  /** Alphabetic baseline, relative to the box's top edge. */
  baseline: number;
}

export interface TextLayout {
  /** CSS font shorthand to draw with. */
  font: string;
  /** The size actually drawn: the element's, or smaller under shrink to fit. */
  fontSizePx: number;
  lineHeightPx: number;
  /**
   * Height of the box the text is drawn and clipped in: the element's own, or
   * taller when an auto-height box has grown to hold its text.
   */
  heightPx: number;
  align: TextElement["align"];
  /** Every wrapped line that is at least partly visible, in order. */
  lines: TextLine[];
  /** All wrapped lines, including any cut off by the box. */
  totalLines: number;
  /** True when the text does not fit its box and some of it is cut off. */
  overflow: boolean;
}

/** The CSS font shorthand for `el` at `sizePx`. */
export function textFont(el: Pick<TextElement, "bold" | "italic" | "fontFamily">, sizePx: number) {
  const parts: string[] = [];
  if (el.italic) parts.push("italic");
  if (el.bold) parts.push("bold");
  parts.push(`${sizePx}px`);
  // Generic families pass through untouched; bundled ones gain a fallback.
  parts.push(cssFontFamily(el.fontFamily));
  return parts.join(" ");
}

interface Wrapped {
  lines: string[];
  /** A word wider than the box had to be split mid-word. */
  brokeWord: boolean;
}

function measure(ctx: TextMeasureContext, text: string): number {
  return ctx.measureText(text).width;
}

/**
 * Break a single token that is too wide for the box into character-wrapped
 * chunks.
 *
 * Letting an over-wide word overflow would push it off the label, and anything
 * past the edge is simply not printed -- a silent data loss on something like
 * an order number. Breaking mid-token is ugly but visible.
 */
function breakLongWord(ctx: TextMeasureContext, word: string, maxWidth: number): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const char of word) {
    const candidate = current + char;
    if (current !== "" && measure(ctx, candidate) > maxWidth) {
      chunks.push(current);
      current = char;
    } else {
      current = candidate;
    }
  }
  if (current !== "") chunks.push(current);
  return chunks;
}

/** Wrap `text` into lines that fit within `maxWidth`, measured with ctx's current font. */
function wrapText(ctx: TextMeasureContext, text: string, maxWidth: number): Wrapped {
  const lines: string[] = [];
  let brokeWord = false;
  // Respect explicit newlines as hard breaks, then word-wrap within each.
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/).filter((w) => w.length > 0);
    if (words.length === 0) {
      lines.push("");
      continue;
    }

    let current = "";
    for (const word of words) {
      const candidate = current === "" ? word : `${current} ${word}`;
      if (measure(ctx, candidate) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current !== "") lines.push(current);
      if (measure(ctx, word) <= maxWidth) {
        current = word;
      } else {
        // Too wide even alone: split it and carry the remainder forward.
        brokeWord = true;
        const chunks = breakLongWord(ctx, word, maxWidth);
        lines.push(...chunks.slice(0, -1));
        current = chunks[chunks.length - 1] ?? "";
      }
    }
    lines.push(current);
  }
  return { lines, brokeWord };
}

function wrapAt(ctx: TextMeasureContext, el: TextElement, sizePx: number): Wrapped {
  ctx.font = textFont(el, sizePx);
  return wrapText(ctx, el.text, el.widthPx);
}

function blockFits(wrapped: Wrapped, sizePx: number, heightPx: number): boolean {
  return wrapped.lines.length * sizePx * LINE_HEIGHT <= heightPx + FIT_EPSILON;
}

/**
 * The largest whole-pixel size, at most the element's own, at which its text
 * fits the box -- preferring sizes that need no mid-word break.
 */
function shrinkSize(ctx: TextMeasureContext, el: TextElement): number {
  const max = el.fontSizePx;
  const min = Math.min(MIN_FIT_FONT_PX, max);

  const search = (fits: (size: number) => boolean): number | null => {
    if (fits(max)) return max;
    let lo = Math.ceil(min);
    let hi = Math.floor(max);
    if (hi >= max) hi -= 1;
    if (lo > hi || !fits(lo)) return null;
    // Invariant: lo fits, everything above hi is known not to.
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (fits(mid)) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };

  const clean = search((size) => {
    const wrapped = wrapAt(ctx, el, size);
    return !wrapped.brokeWord && blockFits(wrapped, size, el.heightPx);
  });
  if (clean !== null) return clean;
  const any = search((size) => blockFits(wrapAt(ctx, el, size), size, el.heightPx));
  return any ?? min;
}

/**
 * Lay `el` out in box-local coordinates (origin at the box's top-left).
 *
 * `ctx` is only measured with; its font is left set to the layout's font.
 */
export function layoutText(ctx: TextMeasureContext, el: TextElement): TextLayout {
  const fontSizePx = el.shrinkToFit ? shrinkSize(ctx, el) : el.fontSizePx;
  const font = textFont(el, fontSizePx);
  ctx.font = font;
  const { lines } = wrapText(ctx, el.text, el.widthPx);
  const lineHeightPx = fontSizePx * LINE_HEIGHT;

  /*
   * Each line's glyphs are centred in its line box from the font's ascent and
   * descent -- the CSS model, and what the inline text editor (a textarea with
   * line-height 1.2) does, so typing does not make the text jump. Falls back
   * to typical sans-serif proportions where the metrics are unavailable.
   */
  const metrics = ctx.measureText("Hg");
  const ascent = metrics.fontBoundingBoxAscent ?? fontSizePx * 0.91;
  const descent = metrics.fontBoundingBoxDescent ?? fontSizePx * 0.21;
  const baselineInLine = lineHeightPx / 2 + (ascent - descent) / 2;

  // Vertical alignment shifts the whole block within the box height. A block
  // taller than its box is anchored at the top whatever the alignment, so the
  // first lines -- usually the important ones -- are the ones that show.
  const blockHeight = lines.length * lineHeightPx;
  // An auto-height box grows to its text. It never shrinks below its stored
  // height here: the editor settles that height, and print must not depend
  // on whether it had settled yet.
  const grows = el.autoHeight === true && !el.shrinkToFit;
  const heightPx = grows ? Math.max(el.heightPx, autoHeightFor(blockHeight)) : el.heightPx;
  const overflow = blockHeight > heightPx + FIT_EPSILON;
  const slack = Math.max(0, heightPx - blockHeight);
  const top = el.verticalAlign === "middle" ? slack / 2 : el.verticalAlign === "bottom" ? slack : 0;

  const x = el.align === "center" ? el.widthPx / 2 : el.align === "right" ? el.widthPx : 0;

  const visible: TextLine[] = [];
  for (let i = 0; i < lines.length; i++) {
    const lineTop = top + i * lineHeightPx;
    if (lineTop >= heightPx) break;
    visible.push({ text: lines[i]!, x, baseline: lineTop + baselineInLine });
  }

  return {
    font,
    fontSizePx,
    lineHeightPx,
    heightPx,
    align: el.align,
    lines: visible,
    totalLines: lines.length,
    overflow,
  };
}

/** Whole pixels that hold a block of text `blockHeight` tall. */
function autoHeightFor(blockHeight: number): number {
  return Math.max(1, Math.ceil(blockHeight - FIT_EPSILON));
}

/**
 * The height an auto-height box should have: exactly its wrapped text, in
 * whole pixels. The editor stores this in `heightPx` whenever the text, font
 * or width changes, so the selection box is the text's box.
 */
export function fittedTextHeight(ctx: TextMeasureContext, el: TextElement): number {
  ctx.font = textFont(el, el.fontSizePx);
  const { lines } = wrapText(ctx, el.text, el.widthPx);
  return autoHeightFor(lines.length * el.fontSizePx * LINE_HEIGHT);
}

/** The context surface `drawTextLayout` draws with. */
export interface TextDrawContext {
  fillStyle: string | CanvasGradient | CanvasPattern;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  save(): void;
  restore(): void;
  beginPath(): void;
  rect(x: number, y: number, w: number, h: number): void;
  clip(): void;
  fillText(text: string, x: number, y: number): void;
}

/**
 * Draw a layout with the box's top-left at the context's origin, clipped to
 * the box. The rasterizer and the editor's text node both call exactly this.
 */
export function drawTextLayout(
  ctx: TextDrawContext,
  layout: TextLayout,
  widthPx: number,
  heightPx: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, widthPx, heightPx);
  ctx.clip();
  ctx.fillStyle = "#000000";
  ctx.font = layout.font;
  ctx.textAlign = layout.align;
  ctx.textBaseline = "alphabetic";
  for (const line of layout.lines) ctx.fillText(line.text, line.x, line.baseline);
  ctx.restore();
}
