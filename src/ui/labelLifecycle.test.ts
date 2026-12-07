import { describe, expect, it } from "vite-plus/test";

import { createBarcodeElement, createDocument, createTextElement } from "../editor/operations.ts";
import {
  duplicateNotice,
  isUntitledName,
  isUntouchedLabel,
  labelNameFromFile,
  nameForImport,
} from "./labelLifecycle.ts";

const empty = { names: [], records: [] };

describe("isUntitledName", () => {
  it("recognises the default names", () => {
    expect(isUntitledName("Untitled label")).toBe(true);
    expect(isUntitledName("Untitled label 12")).toBe(true);
    expect(isUntitledName("  ")).toBe(true);
  });

  it("leaves a chosen name alone, even one that starts the same way", () => {
    expect(isUntitledName("Untitled label copy")).toBe(false);
    expect(isUntitledName("Spring sale")).toBe(false);
  });
});

describe("isUntouchedLabel", () => {
  const blank = { ...createDocument(), name: "Untitled label 2" };

  it("is true for a blank, default-named label with no data", () => {
    expect(isUntouchedLabel(blank, empty)).toBe(true);
  });

  it("is false once anything is on it", () => {
    expect(isUntouchedLabel({ ...blank, elements: [createTextElement(blank)] }, empty)).toBe(false);
  });

  it("is false once it has a name of its own", () => {
    expect(isUntouchedLabel({ ...blank, name: "Bins" }, empty)).toBe(false);
  });

  it("is false once it has merge data", () => {
    expect(isUntouchedLabel(blank, { names: ["sku"], records: [] })).toBe(false);
    expect(isUntouchedLabel(blank, { names: [], records: [{}] })).toBe(false);
  });
});

describe("labelNameFromFile", () => {
  it("names a label after its file, without the extension", () => {
    expect(labelNameFromFile("etsy-order-1234.pdf")).toBe("etsy-order-1234");
    expect(labelNameFromFile("Logo final.PNG")).toBe("Logo final");
    expect(labelNameFromFile("C:\\fakepath\\order 77.jpeg")).toBe("order 77");
  });

  it("says nothing for a pasted image's generic name", () => {
    expect(labelNameFromFile("image.png")).toBeNull();
    expect(labelNameFromFile("blob")).toBeNull();
    expect(labelNameFromFile(".pdf")).toBeNull();
  });

  it("keeps a very long name to a readable length", () => {
    const name = labelNameFromFile(`${"a".repeat(200)}.pdf`)!;
    expect(name.length).toBe(80);
    expect(name.endsWith("…")).toBe(true);
  });
});

describe("nameForImport", () => {
  const unique = (base: string) => `${base} 2`;
  const blank = createDocument();

  it("names an untouched label after the file, made unique", () => {
    expect(nameForImport(blank, empty, "etsy-order-1234.pdf", unique)).toBe("etsy-order-1234 2");
  });

  it("leaves a label with work on it, or a name, as it is", () => {
    const started = { ...blank, elements: [createTextElement(blank)] };
    expect(nameForImport(started, empty, "order.pdf", unique)).toBeNull();
    expect(nameForImport({ ...blank, name: "Mine" }, empty, "order.pdf", unique)).toBeNull();
  });

  it("leaves the name for a pasted image", () => {
    expect(nameForImport(blank, empty, "image.png", unique)).toBeNull();
  });
});

describe("duplicateNotice", () => {
  const base = { ...createDocument(), name: "Order copy" };

  it("says what the copy is called", () => {
    expect(duplicateNotice(base)).toEqual({
      message: "Duplicated as “Order copy”.",
      barcodeIds: [],
    });
  });

  it("points at the barcode, which a copy usually needs changed", () => {
    const barcode = createBarcodeElement(base, "code128");
    const notice = duplicateNotice({ ...base, elements: [barcode] });
    expect(notice.message).toBe(
      "Duplicated as “Order copy”. It has the same barcode: check the barcode value.",
    );
    expect(notice.barcodeIds).toEqual([barcode.id]);
  });
});
