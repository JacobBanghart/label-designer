/**
 * A 300 DPI label, end to end: the raster, a barcode's modules, and what each
 * output -- TSPL, PDF, PNG -- makes of the raster's resolution.
 */

import { describe, expect, it } from "vite-plus/test";
import { createCanvas } from "@napi-rs/canvas";
import { PDFDocument } from "pdf-lib";

import { layoutBarcode } from "../core/barcode/index.ts";
import type { CanvasFactory, CanvasLike } from "../core/canvas.ts";
import type { BarcodeElement, LabelDocument } from "../core/document.ts";
import { documentGeometry } from "../core/label.ts";
import { encodeMonoRasterAsPng } from "../core/png.ts";
import { assertValidRaster, bytesPerRow, getPixel, type MonoRaster } from "../core/raster.ts";
import { DEFAULT_TSPL_SETTINGS, encodeTspl } from "../core/tspl.ts";
import { inToPt } from "../core/units.ts";
import {
  createBarcodeElement,
  createDocument,
  setCustomLabelSize,
  setDocumentDpi,
} from "../editor/operations.ts";
import { buildPdf } from "../transports/pdf/index.ts";
import { rasterizeDocument } from "./index.ts";

const nodeCanvas: CanvasFactory = (width, height) =>
  createCanvas(width, height) as unknown as CanvasLike;

const render = (doc: LabelDocument) => rasterizeDocument(doc, { createCanvas: nodeCanvas });

/** 50 x 30 mm custom stock at 300 DPI. */
function metric300(): LabelDocument {
  return setDocumentDpi(
    setCustomLabelSize(createDocument("4x6"), {
      shape: "rect",
      widthIn: 50 / 25.4,
      heightIn: 30 / 25.4,
    }),
    300,
  );
}

describe("rasterizing at 300 DPI", () => {
  it("renders a preset at its 300 DPI pixel size", async () => {
    const raster = await render(setDocumentDpi(createDocument("4x6"), 300));
    assertValidRaster(raster);
    expect([raster.widthPx, raster.heightPx, raster.dpi]).toEqual([1200, 1800, 300]);
  });

  it("renders a custom size at its geometry, both orientations", async () => {
    const doc = metric300();
    const raster = await render(doc);
    assertValidRaster(raster);
    expect([raster.widthPx, raster.heightPx, raster.dpi]).toEqual([591, 354, 300]);

    const wide = await render({ ...doc, orientation: "landscape" });
    expect([wide.widthPx, wide.heightPx]).toEqual([354, 591]);
  });
});

/** Runs of black along row `y` between x0 and x1, as [start, length]. */
function runs(raster: MonoRaster, y: number, x0: number, x1: number): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  for (let x = x0; x <= x1; x++) {
    const on = x < x1 && getPixel(raster, x, y);
    if (on && start < 0) start = x;
    if (!on && start >= 0) {
      out.push([start, x - start]);
      start = -1;
    }
  }
  return out;
}

describe("barcode module integrity at 300 DPI", () => {
  for (const [name, build] of [
    [
      "a barcode added on a 300 DPI label",
      () => {
        const doc = metric300();
        return { ...doc, elements: [createBarcodeElement(doc, "code128")] };
      },
    ],
    [
      "a barcode converted from 203 DPI",
      () => {
        const doc = createDocument("2x1");
        return setDocumentDpi({ ...doc, elements: [createBarcodeElement(doc, "code128")] }, 300);
      },
    ],
  ] as const) {
    it(`${name}: every printed bar is exactly the laid-out whole number of dots`, async () => {
      const doc = build();
      const el = doc.elements[0] as BarcodeElement;
      const result = layoutBarcode(el, el);
      if (!result.ok) throw new Error(result.error);
      const { layout } = result;
      expect(Number.isInteger(layout.moduleSizePx)).toBe(true);

      const raster = await render(doc);
      const y = Math.round(el.y + layout.heightPx * 0.3);
      const printed = runs(raster, y, Math.floor(el.x), Math.ceil(el.x + el.widthPx));

      expect(printed.length).toBe(layout.bars.length);
      for (const [index, [, width]] of printed.entries()) {
        expect(width).toBe(layout.bars[index]!.w);
        expect(width % layout.moduleSizePx).toBe(0);
      }
      // And the gaps between them: the whole symbol is on the module grid.
      for (let i = 1; i < printed.length; i++) {
        expect(printed[i]![0] - printed[0]![0]).toBe(layout.bars[i]!.x - layout.bars[0]!.x);
      }
    });
  }
});

describe("outputs respect the raster's DPI", () => {
  it("TSPL sizes the label in millimetres from the 300 DPI raster, and sends every dot", async () => {
    const raster = await render(metric300());
    const bytes = encodeTspl(raster, DEFAULT_TSPL_SETTINGS);
    const text = new TextDecoder("latin1").decode(bytes);

    // 591 x 354 dots at 300 DPI = 50.04 x 29.97 mm, rounded up as the vendor
    // filter does.
    expect(text).toContain("SIZE 51 mm ,30 mm\n");
    const marker = `BITMAP 0,0,${bytesPerRow(591)},354,1,`;
    expect(text).toContain(marker);
    const start = text.indexOf(marker) + marker.length;
    expect(bytes.length - start - "\nPRINT 1,1\n".length).toBe(bytesPerRow(591) * 354);
  });

  it("TSPL describes a 4x6 the same physical size at either DPI", async () => {
    const size = (raster: MonoRaster) =>
      /SIZE (\d+) mm ,(\d+) mm/
        .exec(new TextDecoder("latin1").decode(encodeTspl(raster, DEFAULT_TSPL_SETTINGS)))!
        .slice(1);
    const at203 = await render(createDocument("4x6"));
    const at300 = await render(setDocumentDpi(createDocument("4x6"), 300));
    expect(size(at300)).toEqual(size(at203));
  });

  it("PDF pages are the label's physical size at 300 DPI", async () => {
    const doc = metric300();
    const geometry = documentGeometry(doc);
    const pdf = await PDFDocument.load(await buildPdf(await render(doc)));
    const page = pdf.getPage(0);
    expect(page.getWidth()).toBeCloseTo(inToPt(geometry.widthPx / 300), 3);
    expect(page.getWidth()).toBeCloseTo(inToPt(50 / 25.4), 0);
    expect(page.getHeight()).toBeCloseTo(inToPt(geometry.heightPx / 300), 3);
  });

  it("PNG export records the DPI, so it opens at its physical size", async () => {
    const png = await encodeMonoRasterAsPng(await render(metric300()));
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    let offset = 8;
    let phys: number[] | null = null;
    while (offset < png.length) {
      const length = view.getUint32(offset);
      const type = String.fromCharCode(...png.subarray(offset + 4, offset + 8));
      if (type === "pHYs") {
        phys = [view.getUint32(offset + 8), view.getUint32(offset + 12), png[offset + 16]!];
      }
      offset += 12 + length;
    }
    // 300 DPI = 11811 pixels per metre; unit 1 = metre.
    expect(phys).toEqual([11811, 11811, 1]);
  });
});
