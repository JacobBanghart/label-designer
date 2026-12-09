import { describe, expect, it } from "vite-plus/test";

import type { LabelDocument } from "../core/document.ts";
import {
  createBarcodeElement,
  createDocument,
  createShapeElement,
  createTextElement,
} from "../editor/operations.ts";
import { createImageElement } from "../editor/importImage.ts";
import { dropIndex, layerName, layerRows, reorderTargets, truncate } from "./layers.ts";

const base = createDocument();

function docWith(...elements: LabelDocument["elements"]): LabelDocument {
  return { ...base, elements };
}

describe("layerRows", () => {
  it("lists the top of the stack first, with each row's paint index", () => {
    const a = createTextElement(base, "Bottom");
    const b = createTextElement(base, "Top");
    const rows = layerRows(docWith(a, b));
    expect(rows.map((r) => r.label)).toEqual(["Top", "Bottom"]);
    expect(rows.map((r) => r.paintIndex)).toEqual([1, 0]);
  });

  it("names text by its first non-blank line, and bound text by its variable", () => {
    const multi = createTextElement(base, "\n  Ship to  \nSomeone");
    const bound = { ...createTextElement(base, "Ada"), binding: "name" };
    const long = createTextElement(base, "A very long line of text that goes on and on");
    const rows = layerRows(docWith(multi, bound, long));
    expect(rows.map((r) => r.label)).toEqual(["A very long line of text th…", "{name}", "Ship to"]);
  });

  it("names barcodes by symbology and value, and QR as its own kind", () => {
    const code = { ...createBarcodeElement(base, "code128"), value: "0123456789" };
    const ean = { ...createBarcodeElement(base, "ean13"), value: "" };
    const qr = { ...createBarcodeElement(base, "qr"), binding: "url" };
    const [qrRow, eanRow, codeRow] = layerRows(docWith(code, ean, qr));
    expect(codeRow).toMatchObject({ label: "Code 128 0123456789", icon: "barcode" });
    expect(eanRow).toMatchObject({ label: "EAN-13", kindName: "Barcode" });
    expect(qrRow).toMatchObject({ label: "QR {url}", icon: "qr", kindName: "QR code" });
  });

  it("names a Wi-Fi QR code by its network, not its raw WIFI: text", () => {
    const wifi = { ...createBarcodeElement(base, "qr"), value: "WIFI:T:WPA;S:Guest;P:hunter22;;" };
    const blank = { ...createBarcodeElement(base, "qr"), value: "WIFI:T:WPA;S:;P:;;" };
    const [blankRow, wifiRow] = layerRows(docWith(wifi, blank));
    expect(wifiRow).toMatchObject({ label: "Wi-Fi Guest", icon: "qr" });
    expect(blankRow).toMatchObject({ label: "Wi-Fi" });
  });

  it("numbers elements with nothing to show, by kind in paint order, only when repeated", () => {
    const r1 = createShapeElement(base, "rect");
    const r2 = createShapeElement(base, "rect");
    const ellipse = createShapeElement(base, "ellipse");
    const blank = createTextElement(base, "   ");
    const rows = layerRows(docWith(r1, ellipse, r2, blank));
    expect(rows.map((r) => r.label)).toEqual(["Text", "Rectangle 2", "Ellipse", "Rectangle 1"]);
  });

  it("marks selected and clipped rows", () => {
    const a = createShapeElement(base, "rect");
    const b = createShapeElement(base, "line");
    const rows = layerRows(docWith(a, b), [b.id], [a.id]);
    expect(rows.map((r) => [r.label, r.selected, r.clipped])).toEqual([
      ["Line", true, false],
      ["Rectangle", false, true],
    ]);
  });
});

describe("naming (round 3)", () => {
  it("calls a 12-digit retail code UPC-A and a 13-digit one EAN-13", () => {
    const upc = { ...createBarcodeElement(base, "ean13"), value: "012345678905" };
    const ean = { ...createBarcodeElement(base, "ean13"), value: "4006381333931" };
    const [eanRow, upcRow] = layerRows(docWith(upc, ean));
    expect(upcRow!.label).toBe("UPC-A 012345678905");
    expect(eanRow!.label).toBe("EAN-13 4006381333931");
  });

  it("names an image after its file, and numbers unnamed ones", () => {
    const imported = { src: "data:,", widthPx: 10, heightPx: 10 };
    const logo = createImageElement(base, { ...imported, name: "logo.png" });
    const a = createImageElement(base, imported);
    const b = createImageElement(base, imported);
    expect(layerRows(docWith(logo, a, b)).map((r) => r.label)).toEqual([
      "Image 2",
      "Image 1",
      "logo.png",
    ]);
  });

  it("does not say the kind twice", () => {
    const [ellipse, rect] = layerRows(
      docWith(createShapeElement(base, "rect"), createShapeElement(base, "ellipse")),
      [],
      [],
    );
    expect(layerName(rect!)).toBe("Rectangle");
    expect(layerName(ellipse!)).toBe("Ellipse");
    expect(layerName({ kindName: "Rectangle", label: "Rectangle 2", clipped: true })).toBe(
      "Rectangle 2, outside the label",
    );
    expect(layerName({ kindName: "Text", label: "Ship to", clipped: false })).toBe("Text: Ship to");
    expect(
      layerName({ kindName: "Text", label: "Ship to", clipped: true, unprintable: true }),
    ).toBe("Text: Ship to, where the printer can’t print");
    expect(layerName({ kindName: "Text", label: "Text 2 go", clipped: false })).toBe(
      "Text: Text 2 go",
    );
  });
});

describe("dropIndex", () => {
  it("takes the target row's paint index", () => {
    const a = createShapeElement(base, "rect");
    const b = createShapeElement(base, "rect");
    const c = createShapeElement(base, "rect");
    const rows = layerRows(docWith(a, b, c));
    expect(dropIndex(rows, a.id)).toBe(0);
    expect(dropIndex(rows, c.id)).toBe(2);
    expect(dropIndex(rows, "missing")).toBeNull();
  });
});

describe("reorderTargets", () => {
  it("moves the whole selection when the row is in it, otherwise just the row", () => {
    expect(reorderTargets("a", ["a", "b"])).toEqual(["a", "b"]);
    expect(reorderTargets("c", ["a", "b"])).toEqual(["c"]);
  });
});

describe("truncate", () => {
  it("leaves short text alone and ends long text with an ellipsis", () => {
    expect(truncate("short", 10)).toBe("short");
    expect(truncate("exactly ten", 11)).toBe("exactly ten");
    expect(truncate("a long label", 7)).toBe("a long…");
  });
});
