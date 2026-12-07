import { describe, expect, it } from "vite-plus/test";

import type { Element, LabelDocument } from "../core/document.ts";
import {
  cycleSelection,
  describeElement,
  describeSelection,
  elementIdentity,
} from "./keyboardSelection.ts";
import {
  createBarcodeElement,
  createDocument,
  createShapeElement,
  createTextElement,
} from "./operations.ts";

describe("cycleSelection", () => {
  const ids = ["a", "b", "c"];

  it("starts at the first element going forward and the last going back", () => {
    expect(cycleSelection(ids, [], false)).toBe("a");
    expect(cycleSelection(ids, [], true)).toBe("c");
  });

  it("steps through paint order", () => {
    expect(cycleSelection(ids, ["a"], false)).toBe("b");
    expect(cycleSelection(ids, ["c"], true)).toBe("b");
  });

  it("returns null past either end, so Tab can leave the canvas", () => {
    expect(cycleSelection(ids, ["c"], false)).toBeNull();
    expect(cycleSelection(ids, ["a"], true)).toBeNull();
  });

  it("anchors a multiple selection on its most recent member", () => {
    expect(cycleSelection(ids, ["c", "a"], false)).toBe("b");
  });

  it("has nothing to select on an empty label", () => {
    expect(cycleSelection([], [], false)).toBeNull();
  });

  it("restarts from an end when the anchor no longer exists", () => {
    expect(cycleSelection(ids, ["gone"], false)).toBe("a");
  });
});

describe("describeElement", () => {
  const doc = createDocument();

  it("quotes text, collapsing whitespace and truncating long content", () => {
    const text = createTextElement(doc, "Widget");
    expect(describeElement(text)).toBe("Text 'Widget'");
    expect(describeElement({ ...text, text: "  two\n lines " })).toBe("Text 'two lines'");
    const long = describeElement({ ...text, text: "x".repeat(100) });
    expect(long.length).toBeLessThan(50);
    expect(long).toContain("…");
    expect(describeElement({ ...text, text: "  " })).toBe("Empty text");
  });

  it("names a bound variable", () => {
    const text = createTextElement(doc, "Ada");
    expect(describeElement({ ...text, binding: "name" })).toBe("Text 'Ada', variable name");
  });

  it("names barcodes by symbology", () => {
    expect(describeElement(createBarcodeElement(doc, "code128"))).toBe(
      "Code 128 barcode 'BIN-001'",
    );
    expect(describeElement(createBarcodeElement(doc, "qr"))).toMatch(/^QR code /);
    // 12 digits are a UPC-A, 13 an EAN-13: the one symbology covers both.
    expect(describeElement(createBarcodeElement(doc, "ean13"))).toBe(
      "UPC-A barcode '012345678905'",
    );
    expect(describeElement({ ...createBarcodeElement(doc, "ean13"), value: "4006381333931" })).toBe(
      "EAN-13 barcode '4006381333931'",
    );
  });

  it("names an image by its file when it has one", () => {
    const image = {
      id: "i",
      kind: "image",
      x: 0,
      y: 0,
      widthPx: 1,
      heightPx: 1,
      rotation: 0,
      src: "data:,",
      halftone: "threshold",
      threshold: 128,
      invert: false,
    } as const;
    expect(describeElement(image)).toBe("Image");
    expect(describeElement({ ...image, name: "logo.png" })).toBe("Image 'logo.png'");
  });

  it("names every shape kind", () => {
    expect(describeElement(createShapeElement(doc, "rect"))).toBe("Rectangle");
    const rect = createShapeElement(doc, "rect") as Extract<Element, { kind: "rect" }>;
    expect(describeElement({ ...rect, filled: true })).toBe("Filled rectangle");
    expect(describeElement(createShapeElement(doc, "ellipse"))).toBe("Ellipse");
    expect(describeElement(createShapeElement(doc, "line"))).toBe("Line");
    expect(describeElement(createShapeElement(doc, "arrow"))).toBe("Arrow");
    expect(describeElement(createShapeElement(doc, "freehand"))).toBe("Pen stroke");
  });
});

describe("elementIdentity", () => {
  const doc = createDocument();

  it("changes with a barcode's symbology, so the announcement names the new type", () => {
    const barcode = createBarcodeElement(doc, "code128");
    expect(elementIdentity(barcode)).not.toBe(elementIdentity({ ...barcode, symbology: "ean13" }));
  });

  it("ignores content, so typing a value is not read back per keystroke", () => {
    const barcode = createBarcodeElement(doc, "code128");
    expect(elementIdentity({ ...barcode, value: "X" })).toBe(elementIdentity(barcode));
    const text = createTextElement(doc, "a");
    expect(elementIdentity({ ...text, text: "ab" })).toBe(elementIdentity(text));
  });

  it("changes when a shape is filled", () => {
    const rect = createShapeElement(doc, "rect") as Extract<Element, { kind: "rect" }>;
    expect(elementIdentity({ ...rect, filled: true })).not.toBe(elementIdentity(rect));
  });
});

describe("describeSelection", () => {
  const base = createDocument();
  const a = createTextElement(base, "First");
  const b = createTextElement(base, "Widget");
  const c = createShapeElement(base, "rect");
  const doc: LabelDocument = { ...base, elements: [a, b, c] };

  it("gives the element and its position", () => {
    expect(describeSelection(doc, [b.id])).toBe("Text 'Widget', 2 of 3");
  });

  it("counts a multiple selection", () => {
    expect(describeSelection(doc, [a.id, c.id])).toBe("2 of 3 elements selected");
  });

  it("says when nothing is selected", () => {
    expect(describeSelection(doc, [])).toBe("Nothing selected");
  });
});
