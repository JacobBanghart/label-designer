import { describe, expect, it } from "vite-plus/test";

import { createDocument } from "../editor/operations.ts";
import { labelForDroppedFile } from "./droppedFiles.ts";

const pdf = { name: "Etsy label.PDF", type: "" };
const image = { name: "logo.png", type: "image/png" };

describe("labelForDroppedFile", () => {
  it("uses the open label when it is blank", () => {
    expect(labelForDroppedFile(image, createDocument("2x1"), true)).toBeNull();
  });

  it("never uses a label with something on it", () => {
    const open = createDocument("4x6");
    const label = labelForDroppedFile(image, open, false);
    expect(label).toMatchObject({ sizeId: "4x6", elements: [] });
    expect(label?.id).not.toBe(open.id);
  });

  it("leaves a PDF to make its own label, at its own size", () => {
    for (const blank of [true, false]) {
      expect(labelForDroppedFile(pdf, createDocument("2x1"), blank)).toBeNull();
    }
  });

  it("keeps the stock for an image or a spreadsheet", () => {
    expect(labelForDroppedFile(image, createDocument("2x1"), false)?.sizeId).toBe("2x1");
    const sheet = { name: "stock.csv", type: "text/csv" };
    expect(labelForDroppedFile(sheet, createDocument("2x1"), false)?.sizeId).toBe("2x1");
  });

  it("makes no label for a saved label's JSON or a file it can't open", () => {
    for (const name of ["label.json", "letter.docx"]) {
      expect(labelForDroppedFile({ name, type: "" }, createDocument(), false)).toBeNull();
    }
  });
});
