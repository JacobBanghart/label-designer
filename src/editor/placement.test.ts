import { describe, expect, it } from "vite-plus/test";

import type { LabelDocument } from "../core/document.ts";
import { resolveGeometry } from "../core/label.ts";
import { pxToPt } from "../core/units.ts";
import { isOutOfBounds } from "./bounds.ts";
import {
  addElement,
  createBarcodeElement,
  createDocument,
  createTextElement,
} from "./operations.ts";
import { placeAt, placeFree } from "./placement.ts";
import { boundingBox } from "./snapping.ts";

function overlapArea(a: ReturnType<typeof boundingBox>, b: ReturnType<typeof boundingBox>) {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Add text, a barcode, a QR code and more text, the way the toolbar does. */
function addFour(doc: LabelDocument): LabelDocument {
  let current = doc;
  for (const make of [
    (d: LabelDocument) => createTextElement(d),
    (d: LabelDocument) => createBarcodeElement(d, "code128"),
    (d: LabelDocument) => createBarcodeElement(d, "qr"),
    (d: LabelDocument) => createTextElement(d, "More"),
  ]) {
    current = addElement(current, placeFree(current, make(current)));
  }
  return current;
}

describe("placeFree", () => {
  it("leaves the first element centred", () => {
    const doc = createDocument("4x6");
    const text = createTextElement(doc);
    expect(placeFree(doc, text)).toEqual(text);
  });

  // The reported case: text, barcode and QR all landed on the same centre.
  it("keeps new elements from piling on top of each other", () => {
    for (const sizeId of ["4x6", "2x1"] as const) {
      const doc = addFour(createDocument(sizeId));
      const boxes = doc.elements.map((el) => boundingBox(el));
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const smaller = Math.min(
            doc.elements[i]!.widthPx * doc.elements[i]!.heightPx,
            doc.elements[j]!.widthPx * doc.elements[j]!.heightPx,
          );
          // Never fully covered; on a roomy label, not touching at all.
          expect(overlapArea(boxes[i]!, boxes[j]!)).toBeLessThan(smaller);
          if (sizeId === "4x6") expect(overlapArea(boxes[i]!, boxes[j]!)).toBe(0);
        }
      }
    }
  });

  it("never places an element off the label, round stock included", () => {
    for (const sizeId of ["4x6", "2x1", "round108", "round144"] as const) {
      const doc = addFour(createDocument(sizeId));
      const geometry = resolveGeometry(doc.sizeId, doc.orientation, doc.dpi);
      for (const el of doc.elements) expect(isOutOfBounds(el, geometry)).toBe(false);
    }
  });

  it("cascades instead of stacking exactly when the label is full", () => {
    let doc = createDocument("2x1");
    for (let i = 0; i < 6; i++) doc = addElement(doc, placeFree(doc, createTextElement(doc)));
    const corners = new Set(doc.elements.map((el) => `${el.x},${el.y}`));
    expect(corners.size).toBe(doc.elements.length);
  });
});

describe("placeAt", () => {
  it("centres the element on the drop point", () => {
    const doc = createDocument("4x6");
    const text = createTextElement(doc);
    const placed = placeAt(doc, text, { x: 300, y: 400 });
    expect(Math.abs(placed.x + placed.widthPx / 2 - 300)).toBeLessThanOrEqual(1);
    expect(Math.abs(placed.y + placed.heightPx / 2 - 400)).toBeLessThanOrEqual(1);
  });

  it("clamps a drop near the edge onto the label", () => {
    const doc = createDocument("4x6");
    const placed = placeAt(doc, createTextElement(doc), { x: 5, y: 5000 });
    const geometry = resolveGeometry(doc.sizeId, doc.orientation, doc.dpi);
    expect(placed.x).toBe(0);
    expect(placed.y + placed.heightPx).toBe(geometry.heightPx);
  });

  it("pulls a drop in the corner of round stock onto the die-cut", () => {
    const doc = createDocument("round144");
    const placed = placeAt(doc, createTextElement(doc), { x: 0, y: 0 });
    const geometry = resolveGeometry(doc.sizeId, doc.orientation, doc.dpi);
    expect(isOutOfBounds(placed, geometry)).toBe(false);
  });
});

describe("default sizes", () => {
  // 2x1 text used to start at 5.7 pt.
  it("starts text at a readable size on every stock", () => {
    for (const sizeId of ["4x6", "2x1", "round108", "round144"] as const) {
      const pt = pxToPt(createTextElement(createDocument(sizeId)).fontSizePx);
      expect(pt).toBeGreaterThanOrEqual(8);
      expect(pt).toBeLessThanOrEqual(28);
    }
    expect(pxToPt(createTextElement(createDocument("2x1")).fontSizePx)).toBeGreaterThan(10);
  });

  it("starts barcodes inside the label on every stock", () => {
    for (const sizeId of ["4x6", "2x1", "round108", "round144"] as const) {
      const doc = createDocument(sizeId);
      const geometry = resolveGeometry(doc.sizeId, doc.orientation, doc.dpi);
      for (const symbology of ["code128", "ean13", "qr"] as const) {
        expect(isOutOfBounds(createBarcodeElement(doc, symbology), geometry)).toBe(false);
      }
    }
  });
});
