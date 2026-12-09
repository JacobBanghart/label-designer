import { describe, expect, it } from "vite-plus/test";

import { placeBarcode } from "../core/barcode/placement.ts";
import type { BarcodeElement } from "../core/document.ts";
import { documentGeometry } from "../core/label.ts";
import { createHistory } from "./history.ts";
import { barcodeModuleSize, fitBarcodeBox } from "./barcodeFit.ts";
import { addElement, createBarcodeElement, createDocument } from "./operations.ts";
import { editorReducer, type EditorState } from "./store.ts";

function slack(el: BarcodeElement): number {
  const placed = placeBarcode(el);
  if (!placed.ok) throw new Error(placed.error);
  return el.widthPx - placed.placement.layout.widthPx;
}

describe("barcode box", () => {
  it("is created the size of the bars, on every stock", () => {
    for (const sizeId of ["4x6", "2x1", "receipt80", "receipt58"] as const) {
      for (const symbology of ["code128", "ean13", "qr"] as const) {
        const el = createBarcodeElement(createDocument(sizeId), symbology);
        expect(slack(el), `${sizeId} ${symbology}`).toBe(0);
      }
    }
  });

  it("starts GS1-128 and ITF-14 at GS1's minimum bar width where the label has room", () => {
    // 0.495 mm is 4 dots at 203 DPI and 6 at 300.
    const cases = [
      { sizeId: "4x6", orientation: "landscape", dpi: 203, symbology: "gs1_128", module: 4 },
      { sizeId: "4x6", orientation: "landscape", dpi: 300, symbology: "gs1_128", module: 6 },
      { sizeId: "4x6", orientation: "portrait", dpi: 203, symbology: "itf14", module: 4 },
      { sizeId: "4x6", orientation: "portrait", dpi: 300, symbology: "itf14", module: 6 },
    ] as const;
    for (const { sizeId, orientation, dpi, symbology, module } of cases) {
      const doc = { ...createDocument(sizeId, orientation), dpi };
      const el = createBarcodeElement(doc, symbology);
      const name = `${sizeId} ${orientation} ${dpi} ${symbology}`;
      expect(barcodeModuleSize(el), name).toBe(module);
      expect(slack(el), name).toBe(0);
      const geometry = documentGeometry(doc);
      expect(el.x, name).toBeGreaterThanOrEqual(0);
      expect(el.x + el.widthPx, name).toBeLessThanOrEqual(geometry.widthPx);
    }
  });

  it("makes a GS1-128 as wide as fits when the label is too narrow for GS1's minimum", () => {
    // The sample GS1-128 is 242 modules: 4-dot bars need 968 dots, and a 4" label has 812.
    const doc = createDocument("4x6", "portrait");
    const el = createBarcodeElement(doc, "gs1_128");
    expect(barcodeModuleSize(el)).toBe(3);
    expect(el.widthPx).toBeLessThanOrEqual(documentGeometry(doc).widthPx);
    // On a 2x1 the default 80% box was too narrow to draw it at all; it now
    // draws at the one dot that fits, inside the label.
    const doc2x1 = createDocument("2x1");
    const small = createBarcodeElement(doc2x1, "gs1_128");
    expect(barcodeModuleSize(small)).toBe(1);
    expect(slack(small)).toBe(0);
    expect(small.x + small.widthPx).toBeLessThanOrEqual(documentGeometry(doc2x1).widthPx);
  });

  it("starts GS1-128 and ITF-14 bars at GS1's minimum height, 31.75 mm, where the label has room", () => {
    // 31.75 mm is 254 dots at 203 DPI and 375 at 300; the caption sits below.
    const cases = [
      { sizeId: "4x6", orientation: "landscape", dpi: 203, symbology: "gs1_128", bars: 254 },
      { sizeId: "4x6", orientation: "portrait", dpi: 300, symbology: "gs1_128", bars: 375 },
      { sizeId: "4x6", orientation: "portrait", dpi: 203, symbology: "itf14", bars: 254 },
      { sizeId: "4x6", orientation: "landscape", dpi: 300, symbology: "itf14", bars: 375 },
    ] as const;
    for (const { sizeId, orientation, dpi, symbology, bars } of cases) {
      const doc = { ...createDocument(sizeId, orientation), dpi };
      const el = createBarcodeElement(doc, symbology);
      const name = `${sizeId} ${orientation} ${dpi} ${symbology}`;
      const placed = placeBarcode(el);
      if (!placed.ok) throw new Error(placed.error);
      expect(placed.placement.showCaption, name).toBe(true);
      expect(placed.placement.barHeight, name).toBeGreaterThanOrEqual(bars);
      // No taller than it needs: a dot or two over at most.
      expect(placed.placement.barHeight, name).toBeLessThanOrEqual(bars + 2);
      const geometry = documentGeometry(doc);
      expect(el.y, name).toBeGreaterThanOrEqual(0);
      expect(el.y + el.heightPx, name).toBeLessThanOrEqual(geometry.heightPx);
    }
  });

  it("makes a GS1 box as tall as the label when the label is shorter than GS1's height", () => {
    // A 2x1 is 203 dots tall at 203 DPI, short of the 254-dot bars.
    const doc = createDocument("2x1");
    expect(documentGeometry(doc).heightPx).toBe(203);
    const el = createBarcodeElement(doc, "itf14");
    expect([el.y, el.heightPx]).toEqual([0, documentGeometry(doc).heightPx]);
  });

  it("starts Code 128 at 3-dot bars where the label has room across", () => {
    // BIN-001 is 132 modules: 396 dots at 3 a module. A 2x1 is 406 across.
    for (const dpi of [203, 300]) {
      const doc = { ...createDocument("2x1"), dpi };
      const el = createBarcodeElement(doc, "code128");
      expect(barcodeModuleSize(el), `${dpi}`).toBe(3);
      expect(slack(el)).toBe(0);
      expect(el.x).toBeGreaterThanOrEqual(0);
      expect(el.x + el.widthPx).toBeLessThanOrEqual(documentGeometry(doc).widthPx);
    }
    // Already wider on a 4x6: left as it was.
    expect(barcodeModuleSize(createBarcodeElement(createDocument("4x6"), "code128"))).toBe(4);
  });

  it("keeps the usual Code 128 box where 3-dot bars do not fit", () => {
    // A 1" wide label (203 dots) cannot take 396; the bars stay as they were.
    const doc = createDocument("1x1");
    const el = createBarcodeElement(doc, "code128");
    expect(barcodeModuleSize(el)).toBe(1);
    expect(el.x + el.widthPx).toBeLessThanOrEqual(documentGeometry(doc).widthPx);
  });

  it("leaves other symbologies at their usual height", () => {
    const doc = createDocument("4x6");
    expect(createBarcodeElement(doc, "code128").heightPx).toBe(203);
  });

  it("starts inside a receipt's printable band", () => {
    const doc = createDocument("receipt80");
    const geometry = documentGeometry(doc);
    const el = createBarcodeElement(doc);
    expect(el.x).toBeGreaterThanOrEqual(geometry.unprintableXPx);
    expect(el.x + el.widthPx).toBeLessThanOrEqual(geometry.widthPx - geometry.unprintableXPx);
  });

  it("drops the slack about the same centre", () => {
    const el: BarcodeElement = {
      ...createBarcodeElement(createDocument("4x6")),
      x: 100,
      y: 50,
      widthPx: 511,
    };
    const fitted = fitBarcodeBox(el);
    expect(slack(fitted)).toBe(0);
    expect(barcodeModuleSize(fitted)).toBe(barcodeModuleSize(el));
    expect(Math.abs(fitted.x + fitted.widthPx / 2 - (el.x + el.widthPx / 2))).toBeLessThanOrEqual(
      1,
    );
    expect(fitted.heightPx).toBe(el.heightPx);
  });

  it("leaves a value that does not encode alone", () => {
    const el = { ...createBarcodeElement(createDocument("4x6"), "ean13"), value: "12x" };
    expect(fitBarcodeBox(el)).toBe(el);
  });

  it("grows with longer content at the same bar width, until it would leave the label", () => {
    const doc = createDocument("4x6");
    const el = createBarcodeElement(doc);
    const start: EditorState = { history: createHistory(addElement(doc, el)), selectedIds: [] };
    const module = barcodeModuleSize(el);

    const longer = editorReducer(start, {
      type: "update",
      id: el.id,
      patch: { value: "BIN-00123" },
    });
    const grown = longer.history.present.elements[0] as BarcodeElement;
    expect(barcodeModuleSize(grown)).toBe(module);
    expect(grown.widthPx).toBeGreaterThan(el.widthPx);
    expect(slack(grown)).toBe(0);

    const huge = editorReducer(start, {
      type: "update",
      id: el.id,
      patch: { value: "X".repeat(60) },
    });
    const capped = huge.history.present.elements[0] as BarcodeElement;
    expect(capped.widthPx).toBeLessThanOrEqual(documentGeometry(doc).widthPx);
    expect(barcodeModuleSize(capped)).toBeLessThan(module!);
  });

  it("keeps a size set in the same update", () => {
    const doc = createDocument("4x6");
    const el = createBarcodeElement(doc);
    const start: EditorState = { history: createHistory(addElement(doc, el)), selectedIds: [] };
    const next = editorReducer(start, {
      type: "update",
      id: el.id,
      patch: { value: "OTHER", widthPx: 700 },
    });
    expect(next.history.present.elements[0]!.widthPx).toBe(700);
  });
});
