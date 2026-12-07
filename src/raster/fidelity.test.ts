/**
 * Screen/print agreement: the things the editor shows that the print must
 * reproduce dot for dot.
 *
 *   - Barcode bars and spaces are exact module multiples, at any position and
 *     at every right-angle rotation (they used to print one dot too wide).
 *   - A barcode's quiet zone and an image's opaque white clear the artwork
 *     underneath, as they do on the canvas; transparent pixels do not.
 *   - Text is drawn from the shared layout the editor draws from.
 */

import { describe, expect, it } from "vite-plus/test";
import { createCanvas, loadImage } from "@napi-rs/canvas";

import type { CanvasFactory, CanvasLike, ImageDecoder } from "../core/canvas.ts";
import {
  SCHEMA_VERSION,
  type BarcodeElement,
  type Element,
  type LabelDocument,
  type RectElement,
  type TextElement,
} from "../core/document.ts";
import { encodeBarcode, layoutBarcode, type Symbology } from "../core/barcode/index.ts";
import { getPixel, type MonoRaster } from "../core/raster.ts";
import { drawTextLayout, layoutText } from "../core/textLayout.ts";
import { DPI } from "../core/units.ts";

import { rasterizeDocument, thresholdImageData } from "./index.ts";

const nodeCanvas: CanvasFactory = (width, height) =>
  createCanvas(width, height) as unknown as CanvasLike;
const nodeDecoder: ImageDecoder = (src) => loadImage(src);

/** A 6x4 landscape badge: 1218 x 812 device pixels. */
function doc(elements: Element[]): LabelDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: "fidelity",
    name: "fidelity",
    sizeId: "4x6",
    orientation: "landscape",
    dpi: DPI,
    elements,
  };
}

function render(d: LabelDocument): Promise<MonoRaster> {
  return rasterizeDocument(d, { createCanvas: nodeCanvas, decodeImage: nodeDecoder });
}

function barcode(overrides: Partial<BarcodeElement>): BarcodeElement {
  return {
    id: "bc",
    kind: "barcode",
    symbology: "code128",
    value: "ABC-12345",
    ecc: "M",
    showText: false,
    x: 0,
    y: 0,
    widthPx: 100,
    heightPx: 100,
    rotation: 0,
    ...overrides,
  };
}

function rect(overrides: Partial<RectElement>): RectElement {
  return {
    id: "r",
    kind: "rect",
    x: 0,
    y: 0,
    widthPx: 100,
    heightPx: 100,
    rotation: 0,
    strokeWidthPx: 0,
    filled: true,
    cornerRadiusPx: 0,
    ...overrides,
  };
}

/** Alternating run lengths, starting with the first black run and ending with the last. */
function runs(line: readonly boolean[]): number[] {
  const first = line.indexOf(true);
  const last = line.lastIndexOf(true);
  if (first < 0) return [];
  const out: number[] = [];
  let i = first;
  while (i <= last) {
    let j = i;
    while (j <= last && line[j] === line[i]) j++;
    out.push(j - i);
    i = j;
  }
  return out;
}

/** The runs the symbol should print: each module run times the module size. */
function expectedRuns(symbology: Symbology, value: string, moduleSizePx: number): number[] {
  const symbol = encodeBarcode({ symbology, value, ecc: "M" });
  if (symbol.kind !== "linear") throw new Error("linear only");
  return runs([...symbol.modules]).map((n) => n * moduleSizePx);
}

const row = (r: MonoRaster, y: number) =>
  Array.from({ length: r.widthPx }, (_, x) => getPixel(r, x, y));
const column = (r: MonoRaster, x: number) =>
  Array.from({ length: r.heightPx }, (_, y) => getPixel(r, x, y));

describe("barcode bars land on whole device pixels", () => {
  // Box widths chosen so the symbol is centred on a half pixel: the case that
  // used to widen every bar by a dot and narrow every space by one.
  const cases: { symbology: Symbology; value: string }[] = [
    { symbology: "code128", value: "ABC-12345" },
    { symbology: "ean13", value: "012345678905" },
  ];

  for (const { symbology, value } of cases) {
    // Three dots per module, plus 39 spare pixels: an odd remainder, so the
    // centred symbol starts on a half pixel.
    const symbol = encodeBarcode({ symbology, value, ecc: "M" });
    const quiet = symbology === "ean13" ? 9 : 10;
    const widthPx = (symbol.modules.length + quiet * 2) * 3 + 39;
    const layout = layoutBarcode({ symbology, value, ecc: "M" }, { widthPx, heightPx: 151 });
    if (!layout.ok) throw new Error(layout.error);
    const module = layout.layout.moduleSizePx;
    const expected = expectedRuns(symbology, value, module);

    it(`${symbology}: ${module}-dot modules print as exact multiples`, () => {
      expect(module).toBe(3);
      expect((widthPx - layout.layout.widthPx) % 2).toBe(1); // a half-pixel offset
    });

    // Two heights, so that at 90 and 270 degrees one of them puts the
    // rotated centre -- and with it every bar edge -- on a half pixel too.
    for (const rotation of [0, 90, 180, 270]) {
      for (const heightPx of [150, 151]) {
        it(`${symbology} rotated ${rotation}, ${heightPx} tall: runs match the modules`, async () => {
          // Centred on the badge at (609.5, 406 + heightPx / 2).
          const el = barcode({
            symbology,
            value,
            widthPx,
            heightPx,
            x: Math.round(609.5 - widthPx / 2),
            y: 331,
            rotation,
          });
          const r = await render(doc([el]));
          const cx = Math.floor(el.x + widthPx / 2);
          const cy = Math.floor(el.y + heightPx / 2);
          const line = rotation === 0 || rotation === 180 ? row(r, cy) : column(r, cx);
          // A column read top-down runs left-to-right at 90 degrees, right-to-left at 270.
          const want = rotation === 0 || rotation === 90 ? expected : [...expected].reverse();
          expect(runs(line)).toEqual(want);
        });
      }
    }
  }

  it("QR modules are exact multiples too", async () => {
    const el = barcode({
      symbology: "qr",
      value: "https://example.com/x",
      x: 101,
      y: 300,
      widthPx: 251,
      heightPx: 251,
    });
    const r = await render(doc([el]));
    const layout = layoutBarcode(el, el);
    if (!layout.ok) throw new Error(layout.error);
    const module = layout.layout.moduleSizePx;
    for (let i = 0; i < 40; i++) {
      for (const n of runs(row(r, 300 + 60 + i))) expect(n % module).toBe(0);
      for (const n of runs(column(r, 101 + 60 + i))) expect(n % module).toBe(0);
    }
  });
});

describe("overlapping artwork", () => {
  it("a barcode clears its quiet zone over black artwork beneath it", async () => {
    const under = rect({ id: "under", x: 50, y: 50, widthPx: 600, heightPx: 300 });
    const el = barcode({ x: 100, y: 100, widthPx: 501, heightPx: 150 });
    const r = await render(doc([under, el]));

    const layout = layoutBarcode(el, el);
    if (!layout.ok) throw new Error(layout.error);
    const left = Math.round(el.x + layout.layout.offsetX);
    // The left quiet zone, ten modules wide, is clear across the bar height.
    for (let y = 110; y < 240; y++) {
      for (let x = left + 1; x < left + 29; x++) expect(getPixel(r, x, y)).toBe(false);
    }
    // And the bars read exactly as on a white label.
    const inBox = row(r, 175).slice(left, left + layout.layout.widthPx);
    expect(runs(inBox)).toEqual(expectedRuns("code128", "ABC-12345", 3));
    // Outside the barcode's box the artwork still prints.
    expect(getPixel(r, 60, 60)).toBe(true);
  });

  it("an image's opaque white clears what is beneath; transparent pixels do not", async () => {
    // Left half opaque white, right half fully transparent.
    const canvas = createCanvas(100, 100);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 50, 100);
    const src = canvas.toDataURL("image/png");

    const under = rect({ id: "under", x: 0, y: 0, widthPx: 300, heightPx: 300 });
    const image: Element = {
      id: "img",
      kind: "image",
      x: 100,
      y: 100,
      widthPx: 100,
      heightPx: 100,
      rotation: 0,
      src,
      halftone: "threshold",
      threshold: 128,
      invert: false,
    };

    const r = await render(doc([under, image]));
    expect(getPixel(r, 120, 150)).toBe(false); // opaque white: cleared
    expect(getPixel(r, 180, 150)).toBe(true); // transparent: artwork shows through

    // Invert flips the artwork, not the empty space: still see-through there.
    const inverted = await render(doc([under, { ...image, invert: true }]));
    expect(getPixel(inverted, 120, 150)).toBe(true); // white inverted to black
    expect(getPixel(inverted, 180, 150)).toBe(true); // still the rect beneath
    const alone = await render(doc([{ ...image, invert: true }]));
    expect(getPixel(alone, 180, 150)).toBe(false); // nothing beneath: white
  });

  it("paint order decides: artwork above a barcode still prints", async () => {
    const el = barcode({ x: 100, y: 100, widthPx: 501, heightPx: 150 });
    const over = rect({ id: "over", x: 100, y: 100, widthPx: 20, heightPx: 20 });
    const r = await render(doc([el, over]));
    expect(getPixel(r, 110, 110)).toBe(true);
  });
});

describe("text: the rasterizer draws the editor's layout", () => {
  function text(overrides: Partial<TextElement>): TextElement {
    return {
      id: "t",
      kind: "text",
      x: 100,
      y: 60,
      widthPx: 700,
      heightPx: 130,
      rotation: 0,
      text: "Hello Ag",
      fontSizePx: 100,
      fontFamily: "sans-serif",
      bold: false,
      italic: false,
      align: "left",
      verticalAlign: "top",
      ...overrides,
    };
  }

  /** What the editor's TextNode draws: drawTextLayout at the box origin. */
  function editorRender(el: TextElement): MonoRaster {
    const canvas = createCanvas(1218, 812);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 1218, 812);
    ctx.translate(el.x, el.y);
    drawTextLayout(ctx, layoutText(ctx, el), el.widthPx, el.heightPx);
    return thresholdImageData(ctx.getImageData(0, 0, 1218, 812).data, 1218, 812, DPI);
  }

  const variants: [string, Partial<TextElement>][] = [
    ["top", {}],
    ["middle, centred", { verticalAlign: "middle", align: "center" }],
    ["bottom, right", { verticalAlign: "bottom", align: "right", heightPx: 300 }],
    [
      "overflowing",
      { text: "Alexandria Montgomery-Smithson Junior", widthPx: 500, fontSizePx: 60 },
    ],
    ["shrink to fit", { text: "Alexandria Montgomery-Smithson Junior", shrinkToFit: true }],
  ];

  for (const [name, overrides] of variants) {
    it(`${name}: identical pixels`, async () => {
      const el = text(overrides);
      const print = await render(doc([el]));
      const editor = editorRender(el);
      let differing = 0;
      for (let i = 0; i < print.bits.length; i++) if (print.bits[i] !== editor.bits[i]) differing++;
      expect(differing).toBe(0);
    });
  }

  it("overflowing text is clipped to its box, not burned over what is below", async () => {
    const el = text({
      text: "Alexandria Montgomery-Smithson Junior",
      widthPx: 500,
      heightPx: 120,
      fontSizePx: 60,
    });
    const r = await render(doc([el]));
    let below = 0;
    for (let y = el.y + el.heightPx; y < 812; y++) below += row(r, y).filter(Boolean).length;
    expect(below).toBe(0);
    // ...but the part that fits does print.
    expect(row(r, el.y + 40).some(Boolean)).toBe(true);
  });

  it("glyphs sit in the middle of their line box, as on the canvas", async () => {
    const el = text({ text: "H" });
    const r = await render(doc([el]));
    let top = -1;
    let bottom = -1;
    for (let y = 0; y < 812; y++) {
      if (row(r, y).some(Boolean)) {
        if (top < 0) top = y;
        bottom = y;
      }
    }
    const ctx = createCanvas(1, 1).getContext("2d");
    const layout = layoutText(ctx, el);
    // The capital's foot is on the baseline, which is below the line box's
    // middle and above its bottom.
    const baseline = el.y + layout.lines[0]!.baseline;
    expect(Math.abs(bottom + 1 - baseline)).toBeLessThanOrEqual(1);
    expect(baseline).toBeGreaterThan(el.y + layout.lineHeightPx / 2);
    expect(baseline).toBeLessThan(el.y + layout.lineHeightPx);
    expect(top).toBeGreaterThan(el.y);
  });
});
