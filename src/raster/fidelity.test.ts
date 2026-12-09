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
import { documentGeometry } from "../core/label.ts";
import { DPI } from "../core/units.ts";

import { rasterizeDocument, thresholdImageData } from "./index.ts";

const nodeCanvas: CanvasFactory = (width, height) =>
  createCanvas(width, height) as unknown as CanvasLike;
const nodeDecoder: ImageDecoder = (src) => loadImage(src);

type Stock = Pick<LabelDocument, "sizeId" | "orientation" | "dpi" | "customSize">;

/** A 6x4 landscape badge at 203 DPI: 1218 x 812 device pixels. */
const BADGE: Stock = { sizeId: "4x6", orientation: "landscape", dpi: DPI };

/** The stocks every pixel-exactness test runs on: preset, custom, 300 DPI, round. */
const STOCKS: [string, Stock][] = [
  ["6x4 badge at 203 DPI", BADGE],
  ["6x4 badge at 300 DPI", { ...BADGE, dpi: 300 }],
  [
    "custom 4x3in at 300 DPI",
    {
      sizeId: "custom",
      orientation: "portrait",
      dpi: 300,
      customSize: { shape: "rect", widthIn: 4, heightIn: 3 },
    },
  ],
];

function doc(elements: Element[], stock: Stock = BADGE): LabelDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: "fidelity",
    name: "fidelity",
    ...stock,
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
    { symbology: "code39", value: "PART-42" },
    { symbology: "itf14", value: "15400141288763" },
    { symbology: "gs1_128", value: "(01)09506000134352(10)AB1" },
  ];

  for (const [stockName, stock] of STOCKS) {
    const { widthPx: labelW, heightPx: labelH } = documentGeometry(doc([], stock));

    for (const { symbology, value } of cases) {
      // Three dots per module, plus 39 spare pixels: an odd remainder, so a
      // naively centred symbol starts on a half pixel.
      const symbol = encodeBarcode({ symbology, value, ecc: "M" });
      if (symbol.kind !== "linear") throw new Error("linear only");
      const quiet = symbology === "ean13" ? 9 : 10;
      const widthPx = (symbol.modules.length + quiet * 2) * 3 + 39;
      const layout = layoutBarcode({ symbology, value, ecc: "M" }, { widthPx, heightPx: 151 });
      if (!layout.ok) throw new Error(layout.error);
      const module = layout.layout.moduleSizePx;
      const expected = expectedRuns(symbology, value, module);

      it(`${stockName}, ${symbology}: ${module}-dot modules with an odd remainder`, () => {
        expect(module).toBe(3);
        expect((widthPx - layout.layout.widthPx) % 2).toBe(1);
      });

      // Two heights, so that at 90 and 270 degrees one of them puts the
      // rotated centre -- and with it every bar edge -- on a half pixel too.
      // And a fractional position, as alignment and snapping can produce.
      for (const rotation of [0, 90, 180, 270]) {
        for (const [heightPx, nudge] of [
          [150, 0],
          [151, 0],
          [150, 0.5],
        ] as const) {
          it(`${stockName}, ${symbology} rotated ${rotation}, ${heightPx} tall${nudge ? ", at x.5" : ""}: runs match the modules`, async () => {
            const el = barcode({
              symbology,
              value,
              widthPx,
              heightPx,
              x: Math.round(labelW / 2 + 0.5 - widthPx / 2) + nudge,
              y: Math.round(labelH / 2 - heightPx / 2),
              rotation,
            });
            const r = await render(doc([el], stock));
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
  }

  it("QR modules are exact multiples on round stock at 300 DPI", async () => {
    const stock: Stock = { sizeId: "round144", orientation: "portrait", dpi: 300 };
    const el = barcode({
      symbology: "qr",
      value: "https://example.com/x",
      x: 90.5,
      y: 91,
      widthPx: 251,
      heightPx: 251,
      rotation: 90,
    });
    const r = await render(doc([el], stock));
    const layout = layoutBarcode(el, el);
    if (!layout.ok) throw new Error(layout.error);
    const module = layout.layout.moduleSizePx;
    for (let i = 0; i < 40; i++) {
      for (const n of runs(row(r, 91 + 60 + i))) expect(n % module).toBe(0);
      for (const n of runs(column(r, 91 + 60 + i))) expect(n % module).toBe(0);
    }
  });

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

  // Reported: a logo PNG with a transparent background erased what was under it.
  it("a transparent-background logo leaves the ink beneath, threshold or dither", async () => {
    const canvas = createCanvas(100, 100);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#000000";
    ctx.fillRect(40, 40, 20, 20); // the logo; everything else alpha 0
    const src = canvas.toDataURL("image/png");
    const under = rect({ id: "under", x: 0, y: 0, widthPx: 300, heightPx: 300 });
    for (const halftone of ["threshold", "dither"] as const) {
      const image: Element = {
        id: "logo",
        kind: "image",
        x: 100,
        y: 100,
        widthPx: 100,
        heightPx: 100,
        rotation: 0,
        src,
        halftone,
        threshold: 128,
        invert: false,
      };
      const r = await render(doc([under, image]));
      for (const [x, y] of [
        [105, 105],
        [195, 195],
        [120, 150],
        [180, 150],
      ]) {
        expect(getPixel(r, x!, y!), `${halftone} ${x},${y}`).toBe(true);
      }
      expect(getPixel(r, 150, 150)).toBe(true); // the logo itself
    }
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
  function editorRender(el: TextElement, stock: Stock): MonoRaster {
    const { widthPx: w, heightPx: h } = documentGeometry(doc([], stock));
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.translate(el.x, el.y);
    const layout = layoutText(ctx, el);
    drawTextLayout(ctx, layout, el.widthPx, layout.heightPx);
    return thresholdImageData(ctx.getImageData(0, 0, w, h).data, w, h, stock.dpi);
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
    [
      "auto height, grown past its stored box",
      {
        text: "Alexandria Montgomery-Smithson Junior",
        widthPx: 260,
        heightPx: 120,
        fontSizePx: 60,
        autoHeight: true,
      },
    ],
  ];

  const round: Stock = { sizeId: "round144", orientation: "portrait", dpi: 300 };
  for (const [stockName, stock] of [...STOCKS, ["1.44in round at 300 DPI", round] as const]) {
    for (const [name, overrides] of variants) {
      // Grown text would run into the round die-cut, which this editor
      // stand-in does not clip to (the real canvas does).
      if (stock === round && overrides.autoHeight) continue;
      it(`${stockName}, ${name}: identical pixels`, async () => {
        // Round stock clips to its circle, so keep the box inside it.
        const inside = { x: 76, y: 76, widthPx: 280, heightPx: 280 };
        const el = text(stock === round ? { ...overrides, ...inside } : overrides);
        const print = await render(doc([el], stock));
        const editor = editorRender(el, stock);
        let differing = 0;
        for (let i = 0; i < print.bits.length; i++)
          if (print.bits[i] !== editor.bits[i]) differing++;
        expect(differing).toBe(0);
      });
    }
  }

  it("an auto-height box prints every line, even past its stored height", async () => {
    const base = {
      text: "Alexandria Montgomery-Smithson Junior",
      widthPx: 500,
      heightPx: 120,
      fontSizePx: 60,
    };
    const fixed = await render(doc([text(base)]));
    const grown = await render(doc([text({ ...base, autoHeight: true })]));
    let fixedBelow = 0;
    let grownBelow = 0;
    for (let y = base.heightPx + 100; y < 812; y++) {
      fixedBelow += row(fixed, y).filter(Boolean).length;
      grownBelow += row(grown, y).filter(Boolean).length;
    }
    expect(fixedBelow).toBe(0);
    expect(grownBelow).toBeGreaterThan(0);
  });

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
