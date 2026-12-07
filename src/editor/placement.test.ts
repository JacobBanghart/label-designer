import { describe, expect, it } from "vite-plus/test";

import type { LabelDocument, RectElement } from "../core/document.ts";
import { documentGeometry } from "../core/label.ts";
import { pxToPt } from "../core/units.ts";
import { isOutOfBounds } from "./bounds.ts";
import {
  addElement,
  createBarcodeElement,
  createDocument,
  createShapeElement,
  createTextElement,
} from "./operations.ts";
import { placeBarcode } from "../core/barcode/placement.ts";
import { createImageElement } from "./importImage.ts";
import { applyTemplate, TEMPLATES } from "./templates.ts";
import {
  bringOntoLabel,
  placeAt,
  placeFree,
  placeFreeShrinking,
  placeNew,
  SAFE_INSET_IN,
  shapeAt,
} from "./placement.ts";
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
      const geometry = documentGeometry(doc);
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
    const geometry = documentGeometry(doc);
    expect(placed.x).toBe(0);
    expect(placed.y + placed.heightPx).toBe(geometry.heightPx);
  });

  it("pulls a drop in the corner of round stock onto the die-cut", () => {
    const doc = createDocument("round144");
    const placed = placeAt(doc, createTextElement(doc), { x: 0, y: 0 });
    const geometry = documentGeometry(doc);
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
      const geometry = documentGeometry(doc);
      for (const symbology of ["code128", "ean13", "qr"] as const) {
        expect(isOutOfBounds(createBarcodeElement(doc, symbology), geometry)).toBe(false);
      }
    }
  });
});

describe("placeFreeShrinking", () => {
  const shipping = () =>
    applyTemplate(createDocument("4x6"), TEMPLATES.find((t) => t.name === "Shipping label")!);
  const logo = (doc: LabelDocument) =>
    createImageElement(doc, { src: "data:image/png;base64,", widthPx: 300, heightPx: 100 });

  it("puts an image on a full label somewhere free, smaller, with its proportions", () => {
    const doc = shipping();
    const image = logo(doc);
    // At its default size there is no free spot on this label.
    const unshrunk = placeFree(doc, image);
    expect(doc.elements.some((el) => overlapArea(boundingBox(el), boundingBox(unshrunk)) > 0)).toBe(
      true,
    );

    const placed = placeFreeShrinking(doc, image);
    expect(isOutOfBounds(placed, documentGeometry(doc))).toBe(false);
    for (const el of doc.elements) {
      expect(overlapArea(boundingBox(el), boundingBox(placed))).toBeLessThanOrEqual(1);
    }
    expect(placed.widthPx).toBeLessThan(image.widthPx);
    expect(placed.widthPx / placed.heightPx).toBeCloseTo(image.widthPx / image.heightPx, 1);
  });

  it("keeps the full size when there is room", () => {
    const doc = createDocument("4x6");
    const image = logo(doc);
    expect(placeFreeShrinking(doc, image)).toEqual(image);
  });
});

describe("bringOntoLabel", () => {
  const geometry = documentGeometry(createDocument("4x6"));

  it("puts an element back where it was before it was dragged off", () => {
    const doc = createDocument("4x6");
    const text = { ...createTextElement(doc), x: 100, y: 200 };
    const before = addElement(doc, text);
    const after = {
      ...before,
      elements: before.elements.map((el) => ({ ...el, x: geometry.widthPx - 20 })),
    };
    const fixed = bringOntoLabel(after, [text.id], [doc, before]);
    expect(fixed.elements[0]).toMatchObject({ x: 100, y: 200 });
  });

  it("without an on-label past, moves to the nearest free spot rather than onto a neighbour", () => {
    const doc = createDocument("4x6");
    const right = { ...createTextElement(doc, "R"), x: geometry.widthPx - 300, y: 100 };
    const stray = { ...createTextElement(doc, "S"), x: geometry.widthPx - 100, y: 100 };
    const both = addElement(addElement(doc, right), stray);
    expect(isOutOfBounds(both.elements[1]!, geometry)).toBe(true);
    const fixed = bringOntoLabel(both, [stray.id], []);
    const moved = fixed.elements[1]!;
    expect(isOutOfBounds(moved, geometry)).toBe(false);
    expect(overlapArea(boundingBox(moved), boundingBox(right))).toBe(0);
  });

  it("leaves elements already on the label alone", () => {
    const doc = addElement(createDocument("4x6"), createTextElement(createDocument("4x6")));
    expect(bringOntoLabel(doc, [doc.elements[0]!.id], [])).toEqual(doc);
  });
});

describe("placeNew", () => {
  const template = (name: string) =>
    applyTemplate(createDocument("4x6"), TEMPLATES.find((t) => t.name === name)!);
  const inset = (doc: LabelDocument) => Math.round(doc.dpi * SAFE_INSET_IN);
  const covers = (doc: LabelDocument, placed: ReturnType<typeof boundingBox>) =>
    doc.elements.map((el) => overlapArea(boundingBox(el), placed));

  function expectInset(doc: LabelDocument, el: LabelDocument["elements"][number]) {
    const geometry = documentGeometry(doc);
    const box = boundingBox(el);
    expect(box.left).toBeGreaterThanOrEqual(inset(doc));
    expect(box.top).toBeGreaterThanOrEqual(inset(doc));
    expect(box.right).toBeLessThanOrEqual(geometry.widthPx - inset(doc));
    expect(box.bottom).toBeLessThanOrEqual(geometry.heightPx - inset(doc));
  }

  it("keeps new elements a safe distance from the label's edge", () => {
    for (const sizeId of ["4x6", "2x1"] as const) {
      let doc = createDocument(sizeId);
      for (let i = 0; i < 4; i++) {
        const el = placeNew(doc, createTextElement(doc));
        expectInset(doc, el);
        doc = addElement(doc, el);
      }
    }
  });

  // Reported: a logo added to the shipping label covered its barcode.
  it("puts a logo on the shipping label in free space, still readable", () => {
    const doc = template("Shipping label");
    const logo = createImageElement(doc, {
      src: "data:image/png;base64,",
      widthPx: 600,
      heightPx: 200,
    });
    const placed = placeNew(doc, logo);
    for (const area of covers(doc, boundingBox(placed))) expect(area).toBeLessThanOrEqual(1);
    expect(Math.max(placed.widthPx, placed.heightPx)).toBeGreaterThanOrEqual(doc.dpi * 0.75);
    expectInset(doc, placed);
  });

  it("leaves an image at its readable size, centred, when nothing fits", () => {
    let doc = createDocument("2x1");
    // Fill the label edge to edge.
    doc = addElement(doc, {
      ...(createShapeElement(doc, "rect") as RectElement),
      filled: true,
      x: 0,
      y: 0,
      widthPx: 406,
      heightPx: 203,
    });
    const logo = createImageElement(doc, { src: "data:,", widthPx: 300, heightPx: 150 });
    expect(placeNew(doc, logo)).toEqual(logo);
  });

  // Reported: a barcode added to the name badge covered {name}.
  it("puts a new barcode where it covers no text, and it still scans", () => {
    for (const name of ["Name badge", "Shipping label", "Product label"]) {
      const doc = template(name);
      for (const symbology of ["code128", "qr"] as const) {
        const placed = placeNew(doc, createBarcodeElement(doc, symbology));
        const result = placeBarcode(placed);
        expect(result.ok).toBe(true);
        // The shipping and product labels are full: a barcode there must
        // overlap something, so only the badge is held to covering no text.
        if (name !== "Name badge") continue;
        doc.elements.forEach((el, i) => {
          if (el.kind === "text") {
            expect(covers(doc, boundingBox(placed))[i], `${name} ${symbology}`).toBe(0);
          }
        });
      }
    }
  });

  it("goes inside an outlined frame, not on top of it", () => {
    let doc = createDocument("4x6");
    const frame = {
      ...createShapeElement(doc, "rect"),
      x: 20,
      y: 20,
      widthPx: 772,
      heightPx: 1178,
    };
    doc = addElement(doc, frame);
    const placed = placeNew(doc, createTextElement(doc));
    const box = boundingBox(placed);
    expect(box.left).toBeGreaterThan(frame.x + frame.strokeWidthPx);
    expect(box.top).toBeGreaterThan(frame.y + frame.strokeWidthPx);
    expect(box.right).toBeLessThan(frame.x + frame.widthPx - frame.strokeWidthPx);
  });

  it("covers as little as possible on a label with no room", () => {
    let doc = createDocument("2x1");
    const left = {
      ...(createShapeElement(doc, "rect") as RectElement),
      filled: true,
      x: 0,
      y: 0,
      widthPx: 300,
      heightPx: 203,
    };
    doc = addElement(doc, left);
    const placed = placeNew(doc, createShapeElement(doc, "rect"));
    // The free strip on the right is too narrow, so it overlaps, but least.
    const centred = createShapeElement(doc, "rect");
    expect(overlapArea(boundingBox(placed), boundingBox(left))).toBeLessThan(
      overlapArea(boundingBox(centred), boundingBox(left)),
    );
  });
});

describe("createShapeElement", () => {
  it("is a physical default size: 1 by 0.5 inches, a one-inch line", () => {
    for (const dpi of [203, 300]) {
      const doc = { ...createDocument("4x6"), dpi };
      expect(createShapeElement(doc, "rect")).toMatchObject({
        widthPx: dpi,
        heightPx: Math.round(dpi / 2),
      });
      expect(createShapeElement(doc, "line").widthPx).toBe(dpi);
    }
  });

  it("fits a label too small for the default", () => {
    const doc = createDocument("round108");
    const geometry = documentGeometry(doc);
    const rect = createShapeElement(doc, "rect");
    expect(rect.widthPx).toBeLessThanOrEqual(geometry.widthPx);
    expect(isOutOfBounds(rect, geometry)).toBe(false);
  });
});

describe("createTextElement", () => {
  it("is one line tall", () => {
    const text = createTextElement(createDocument("4x6"));
    expect(text.heightPx).toBe(Math.ceil(text.fontSizePx * 1.2));
  });
});

describe("shapeAt", () => {
  it("centres a default-size shape on the click", () => {
    const doc = createDocument("4x6");
    const rect = shapeAt(doc, "rect", { x: 400, y: 600 })!;
    expect(rect).toMatchObject({ kind: "rect", widthPx: 203, heightPx: 102 });
    expect(Math.abs(rect.x + rect.widthPx / 2 - 400)).toBeLessThanOrEqual(1);
    expect(Math.abs(rect.y + rect.heightPx / 2 - 600)).toBeLessThanOrEqual(1);
    expect(shapeAt(doc, "arrow", { x: 400, y: 600 })).toMatchObject({
      kind: "arrow",
      widthPx: 203,
    });
  });

  it("keeps a shape clicked at the edge on the label", () => {
    const doc = createDocument("2x1");
    const shape = shapeAt(doc, "ellipse", { x: 0, y: 0 })!;
    expect(isOutOfBounds(shape, documentGeometry(doc))).toBe(false);
  });

  it("places nothing for the pen, whose stroke is the drag", () => {
    expect(shapeAt(createDocument("4x6"), "freehand", { x: 10, y: 10 })).toBeNull();
  });
});
