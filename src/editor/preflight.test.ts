import { describe, expect, it } from "vite-plus/test";

import type { BarcodeElement } from "../core/document.ts";
import { validateDataset } from "../core/merge.ts";
import {
  addElement,
  createBarcodeElement,
  createDocument,
  createTextElement,
} from "./operations.ts";
import { barcodeProblems } from "./preflight.ts";

function withBarcode(patch: Partial<BarcodeElement> = {}) {
  let doc = createDocument();
  doc = addElement(doc, createTextElement(doc));
  const barcode = { ...createBarcodeElement(doc, "ean13"), ...patch };
  return { doc: addElement(doc, barcode), id: barcode.id };
}

describe("barcodeProblems", () => {
  it("passes a label whose barcodes all print", () => {
    expect(barcodeProblems(withBarcode().doc)).toEqual([]);
  });

  // A single-label print of this used to succeed with the barcode missing.
  it("finds a value that will not encode", () => {
    const { doc, id } = withBarcode({ value: "12" });
    expect(barcodeProblems(doc)).toEqual([
      { elementId: id, value: "12", message: expect.stringContaining("12 or 13") },
    ]);
  });

  it("finds a value that encodes but does not fit its box", () => {
    const { doc, id } = withBarcode({ widthPx: 20 });
    const problems = barcodeProblems(doc);
    expect(problems.map((p) => p.elementId)).toEqual([id]);
  });
});

describe("validateDataset", () => {
  // Merge runs only checked that values encode, so one too big for its box
  // still dropped out of the run silently.
  it("checks each record's barcode fits its box, as the rasterizer does", () => {
    const { doc } = withBarcode({ widthPx: 20 });
    const problems = validateDataset(doc, { names: [], records: [{}] });
    expect(problems).toHaveLength(1);
    expect(problems[0]!.row).toBe(0);
  });
});
