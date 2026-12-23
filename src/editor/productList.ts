/**
 * Recognises a product list in imported data (a shop's or till's export) and
 * sets up product labels for it: name, price and barcode bound to the right
 * columns, so nobody has to do that by hand.
 *
 * By column heading only, in the browser: nothing is asked of the shop's own
 * servers. The headings are the ones Shopify and WooCommerce document, and
 * the plain names most other exports use.
 */

import { checkEan13 } from "../core/barcode/ean13.ts";
import type { Dataset, MergeRecord } from "../core/merge.ts";

/** Headings, lower case with only letters and digits, best first. */
const NAME = ["title", "itemname", "productname", "producttitle", "name", "product", "item"];
const VARIANT = ["variationname", "variantname", "variant", "option1value"];
const PRICE = ["price", "variantprice", "regularprice", "retailprice", "sellingprice", "unitprice"];
const CODE = ["barcodes", "barcode", "variantbarcode", "gtin", "gtinupceanorisbn", "upc", "ean"];
const SKU = ["sku", "variantsku", "itemsku"];
/** Shopify: the rows of one product share it, and only the first has the title. */
const HANDLE = ["handle", "urlhandle"];

/** What shops write for "this product has no variants", and for "no fixed price". */
const NO_VARIANT = /^(default title|default|regular)$/i;

export interface ProductList {
  /** The imported rows, tidied: one per product or variant that can be labelled. */
  dataset: Dataset;
  name: string;
  /** Null when there is no such column, or nothing in it. */
  variant: string | null;
  price: string | null;
  code: string | null;
  /** UPC or EAN when every code is one, else Code 128, which takes anything. */
  symbology: "ean13" | "code128";
}

const plain = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Null when this isn't recognisably a list of products. */
export function readProductList(dataset: Dataset): ProductList | null {
  const { names, records } = dataset;
  const find = (wanted: readonly string[]) => {
    for (const heading of wanted) {
      const found = names.find((name) => plain(name) === heading);
      if (found !== undefined) return found;
    }
    return null;
  };
  const name = find(NAME);
  const price = find(PRICE);
  const variant = find(VARIANT);
  const handle = find(HANDLE);
  const barcode = find(CODE);
  const sku = find(SKU);
  // A name alone could be a list of people.
  if (name === null || (price === null && barcode === null && sku === null)) return null;

  const cell = (record: MergeRecord, column: string | null) =>
    column === null ? "" : (record[column] ?? "").trim();
  const filled = (rows: readonly MergeRecord[], column: string | null) =>
    rows.filter((row) => cell(row, column) !== "").length;

  const rows: MergeRecord[] = [];
  let last = { handle: "", name: "" };
  for (const record of records) {
    const its = { handle: cell(record, handle), name: cell(record, name) };
    if (its.name === "" && its.handle !== "" && its.handle === last.handle) its.name = last.name;
    if (its.name !== "") last = its;
    // A row that only adds a photo has a name to inherit and nothing to print.
    if (its.name === "") continue;
    if (!cell(record, price) && !cell(record, barcode) && !cell(record, sku)) continue;
    const row = { ...record, [name]: its.name };
    if (price !== null && !/\d/.test(cell(record, price))) row[price] = "";
    if (variant !== null && NO_VARIANT.test(cell(record, variant))) row[variant] = "";
    // Several barcodes in one cell: the first.
    if (barcode !== null) row[barcode] = cell(record, barcode).split(/[,;|]/)[0]!.trim();
    rows.push(row);
  }
  if (rows.length === 0) return null;

  // Whichever identifies more of the products; a real barcode on a tie.
  const code = filled(rows, sku) > filled(rows, barcode) ? sku : barcode;
  const codes = rows.map((row) => cell(row, code)).filter((value) => value !== "");
  return {
    dataset: { names, records: rows },
    name,
    variant: filled(rows, variant) > 0 ? variant : null,
    price: filled(rows, price) > 0 ? price : null,
    code: codes.length > 0 ? code : null,
    symbology:
      codes.length > 0 && codes.every((value) => checkEan13(value).ok) ? "ean13" : "code128",
  };
}
