import { describe, expect, it } from "vite-plus/test";

import { createDocument } from "../editor/operations.ts";
import { labelForDroppedFile } from "./droppedFiles.ts";

const pdf = { name: "Etsy label.PDF", type: "" };
const image = { name: "logo.png", type: "image/png" };
const DPI = 203;

describe("labelForDroppedFile", () => {
  it("uses the open label when it is blank and big enough", () => {
    expect(labelForDroppedFile(pdf, createDocument("4x6"), true, DPI)).toBeNull();
    expect(labelForDroppedFile(image, createDocument("2x1"), true, DPI)).toBeNull();
  });

  it("never uses a label with something on it", () => {
    const open = createDocument("4x6");
    const label = labelForDroppedFile(pdf, open, false, DPI);
    expect(label).toMatchObject({ sizeId: "4x6", elements: [] });
    expect(label?.id).not.toBe(open.id);
  });

  it("gives a PDF a 4x6 label when the open stock is too small, a sheet or a receipt", () => {
    for (const size of ["2x1", "round144", "avery-5163", "receipt80"] as const) {
      for (const blank of [true, false]) {
        const label = labelForDroppedFile(pdf, createDocument(size), blank, 300);
        expect(label, size).toMatchObject({ sizeId: "4x6", dpi: 300 });
      }
    }
  });

  it("keeps the stock for anything else", () => {
    expect(labelForDroppedFile(image, createDocument("2x1"), false, DPI)?.sizeId).toBe("2x1");
    const sheet = { name: "stock.csv", type: "text/csv" };
    expect(labelForDroppedFile(sheet, createDocument("2x1"), false, DPI)?.sizeId).toBe("2x1");
  });

  it("makes no label for a saved label's JSON or a file it can't open", () => {
    for (const name of ["label.json", "letter.docx"]) {
      expect(labelForDroppedFile({ name, type: "" }, createDocument(), false, DPI)).toBeNull();
    }
  });
});
