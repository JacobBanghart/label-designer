import { describe, expect, it } from "vite-plus/test";

import { isBarcodeElement, type LabelDocument } from "../core/document.ts";
import { layoutBarcode } from "../core/barcode/index.ts";
import { boundNames, resolveDocument } from "../core/merge.ts";
import { outOfBoundsIds } from "./bounds.ts";
import { parseCsv } from "./csv.ts";
import { createDocument } from "./operations.ts";
import { readProductList } from "./productList.ts";
import { applyTemplate, productListTemplate } from "./templates.ts";

function table(csv: string) {
  const result = parseCsv(csv);
  if (!result.ok) throw new Error(result.error);
  return { names: result.parsed.headers, records: result.parsed.rows };
}

/** Shopify's older headings: a second variant and a photo-only row share the handle. */
const SHOPIFY = `Handle,Title,Option1 Name,Option1 Value,Variant SKU,Variant Price,Variant Barcode,Image Src
mug,Blue mug,Size,Small,MUG-S,9.99,012345678905,https://shop.example/1.jpg
mug,,,Large,MUG-L,12.99,,
mug,,,,,,,https://shop.example/2.jpg
card,Gift card,Title,Default Title,CARD,25.00,,`;

const SHOPIFY_NEW = `Title,URL handle,SKU,Barcodes,Option1 value,Price
Blue mug,mug,MUG-S,"012345678905, 4006381333931",Small,9.99
Red mug,red-mug,MUG-R,4006381333931,Small,9.99`;

const WOO = `ID,Type,SKU,"GTIN, UPC, EAN, or ISBN",Name,Published,Regular price
12,simple,TEA-1,4006381333931,Green tea,1,4.50`;

describe("readProductList", () => {
  it("reads Shopify's export: titles carried down, photo rows dropped", () => {
    const list = readProductList(table(SHOPIFY))!;
    expect(list).toMatchObject({
      name: "Title",
      variant: "Option1 Value",
      price: "Variant Price",
      // Only one product has a barcode; all have a SKU.
      code: "Variant SKU",
      symbology: "code128",
    });
    expect(list.dataset.records.map((r) => [r.Title, r["Option1 Value"]])).toEqual([
      ["Blue mug", "Small"],
      ["Blue mug", "Large"],
      ["Gift card", ""],
    ]);
  });

  it("reads Shopify's newer headings, taking the first of several barcodes", () => {
    const list = readProductList(table(SHOPIFY_NEW))!;
    expect(list).toMatchObject({ code: "Barcodes", symbology: "ean13" });
    expect(list.dataset.records[0]!.Barcodes).toBe("012345678905");
  });

  it("reads WooCommerce's export", () => {
    expect(readProductList(table(WOO))).toMatchObject({
      name: "Name",
      price: "Regular price",
      code: "GTIN, UPC, EAN, or ISBN",
      symbology: "ean13",
      variant: null,
    });
  });

  it("reads a plain list, and leaves out a price that isn't a number", () => {
    const list = readProductList(table("Item Name,Price,SKU\nCoffee,Variable,C1\nTea,3.00,T1"))!;
    expect(list.dataset.records.map((r) => r.Price)).toEqual(["", "3.00"]);
  });

  it("leaves other lists alone", () => {
    expect(readProductList(table("Name,Company\nAda Lovelace,Engines Ltd"))).toBeNull();
    expect(readProductList(table("Order,Address\n1,1 Main St"))).toBeNull();
    expect(readProductList(table("Name,Price\n,"))).toBeNull();
  });
});

describe("productListTemplate", () => {
  for (const [shop, csv] of Object.entries({
    SHOPIFY,
    SHOPIFY_NEW,
    WOO,
    plain: "Name,Price\nA,1",
  })) {
    it(`makes a label that prints for every row (${shop})`, () => {
      const list = readProductList(table(csv))!;
      const doc: LabelDocument = applyTemplate(createDocument("4x6"), productListTemplate(list));
      expect(doc.sizeId).toBe("2x1");
      expect(outOfBoundsIds(doc)).toEqual([]);
      const columns = [list.name, list.variant, list.price, list.code].filter((c) => c !== null);
      expect(boundNames(doc).sort()).toEqual(columns.sort());
      for (const record of list.dataset.records) {
        for (const el of resolveDocument(doc, record).elements.filter(isBarcodeElement)) {
          const drawn = layoutBarcode(
            { symbology: el.symbology, value: el.value, ecc: el.ecc },
            { widthPx: el.widthPx, heightPx: el.heightPx },
          );
          expect(drawn.ok, el.value).toBe(true);
        }
      }
    });
  }
});
