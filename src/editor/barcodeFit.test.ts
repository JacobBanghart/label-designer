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
