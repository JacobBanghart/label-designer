/**
 * The label a PDF page is for, read from the page itself.
 *
 * A page the size of a label is that label, so it keeps its size and margins.
 * A page of ordinary paper (Letter, A4) only carries a label somewhere on it,
 * so what counts there is how big the print is.
 *
 * Kept free of pdf.js and the DOM so it can be tested directly.
 */

import {
  chooseStock,
  CUSTOM_SIZE_LIMITS,
  documentSheet,
  documentStock,
  LABEL_SIZES,
  PRESET_SIZES,
  stockFamily,
  type LabelSize,
  type Orientation,
  type SizeChoice,
  type SizedDocument,
  type StockSize,
} from "../core/label.ts";

export interface SizeIn {
  widthIn: number;
  heightIn: number;
}

export interface PdfPageSize {
  page: SizeIn;
  /** The label found on the page, or all of its print; see labelBounds. */
  print: SizeIn;
}

export interface PdfLabelChoice {
  size: SizeChoice;
  /** The page is the label: keep its margins instead of cropping to the print. */
  wholePage: boolean;
}

/** Wider than this, a page is paper: most label printers take 4 in stock. */
const LABEL_PAGE_MAX_SHORT_IN = 4.4;
/**
 * How far off a page may be and still be meant for a stock. Covers A6 and
 * 100 x 150 mm pages, which go on 4x6 labels, and sizes rounded to points.
 */
const NEAR = 0.035;
/** Tighter for the stock library, which has many sizes close together. */
const LIBRARY_NEAR_IN = 0.015;
/** Print on paper no bigger than this is a small label, not a shipping label. */
const SMALL_PRINT_IN = { long: 3, short: 2 };
/** The least a label can measure and still take a shipping label. */
const SHIPPING_MIN_IN = { long: 5.5, short: 3.5 };

/** Plain rectangular labels among the everyday sizes: no round ones and no receipts. */
const LABEL_PRESETS = PRESET_SIZES.filter(
  (size) => size.shape === "rect" && stockFamily(size) !== "receipt",
);

function turned(stock: SizeIn, orientation: Orientation): SizeIn {
  return orientation === "portrait" ? stock : { widthIn: stock.heightIn, heightIn: stock.widthIn };
}

/** Which way round `stock` matches `size`, or null when it doesn't. */
function matches(stock: SizeIn, size: SizeIn, slack: (side: number) => number): Orientation | null {
  for (const orientation of ["portrait", "landscape"] as const) {
    const { widthIn, heightIn } = turned(stock, orientation);
    if (
      Math.abs(widthIn - size.widthIn) <= slack(widthIn) &&
      Math.abs(heightIn - size.heightIn) <= slack(heightIn)
    ) {
      return orientation;
    }
  }
  return null;
}

/** The open label's stock, when it is a plain label someone may have loaded. */
function loadedStock(doc: SizedDocument): StockSize | null {
  const stock = documentStock(doc);
  if (documentSheet(doc) || stock.shape !== "rect") return null;
  return "id" in stock && stockFamily(stock as LabelSize) === "receipt" ? null : stock;
}

/** `doc`'s own size fields, the given way round. */
function sameSize(doc: SizedDocument, orientation: Orientation): SizeChoice {
  return doc.customSize
    ? { sizeId: doc.sizeId, customSize: doc.customSize, orientation }
    : { sizeId: doc.sizeId, orientation };
}

/**
 * The label to make for a page. `open` is the label already in the editor: its
 * stock is likely what is in the printer, so it wins over a named size that
 * fits the page equally well.
 */
export function labelSizeForPdfPage(
  { page, print }: PdfPageSize,
  open: SizedDocument & { orientation: Orientation },
): PdfLabelChoice {
  const loaded = loadedStock(open);
  const short = Math.min(page.widthIn, page.heightIn);
  const long = Math.max(page.widthIn, page.heightIn);

  if (
    short >= CUSTOM_SIZE_LIMITS.minIn &&
    short <= LABEL_PAGE_MAX_SHORT_IN &&
    long <= CUSTOM_SIZE_LIMITS.maxIn
  ) {
    const near = (side: number) => side * NEAR;
    const asLoaded = loaded && matches(loaded, page, near);
    if (asLoaded) return { size: sameSize(open, asLoaded), wholePage: true };
    for (const preset of LABEL_PRESETS) {
      const orientation = matches(preset, page, near);
      if (orientation) return { size: { sizeId: preset.id, orientation }, wholePage: true };
    }
    for (const named of LABEL_SIZES) {
      if (named.sheet || named.shape !== "rect") continue;
      const orientation = matches(named, page, () => LIBRARY_NEAR_IN);
      if (orientation) return { size: { sizeId: named.id, orientation }, wholePage: true };
    }
    const hundredths = (side: number) => Math.round(side * 100) / 100;
    const size = chooseStock(
      { shape: "rect", widthIn: hundredths(page.widthIn), heightIn: hundredths(page.heightIn) },
      "portrait",
    );
    return { size, wholePage: true };
  }

  const printShort = Math.min(print.widthIn, print.heightIn);
  const printLong = Math.max(print.widthIn, print.heightIn);
  if (printLong <= SMALL_PRINT_IN.long && printShort <= SMALL_PRINT_IN.short) {
    const holds = (stock: SizeIn) =>
      Math.max(stock.widthIn, stock.heightIn) >= printLong &&
      Math.min(stock.widthIn, stock.heightIn) >= printShort;
    /** Turned so its long side runs along the print's. */
    const facing = (stock: SizeIn): Orientation =>
      print.widthIn >= print.heightIn === stock.widthIn >= stock.heightIn
        ? "portrait"
        : "landscape";
    if (loaded && holds(loaded) && Math.max(loaded.widthIn, loaded.heightIn) <= SMALL_PRINT_IN.long)
      return { size: sameSize(open, facing(loaded)), wholePage: false };
    const [smallest] = LABEL_PRESETS.filter(holds).sort(
      (a, b) => a.widthIn * a.heightIn - b.widthIn * b.heightIn,
    );
    if (smallest) {
      return { size: { sizeId: smallest.id, orientation: facing(smallest) }, wholePage: false };
    }
  }

  // A shipping label, turned to suit whichever way the label is.
  const takesShipping =
    loaded &&
    Math.min(loaded.widthIn, loaded.heightIn) >= SHIPPING_MIN_IN.short &&
    Math.max(loaded.widthIn, loaded.heightIn) >= SHIPPING_MIN_IN.long;
  return {
    size: takesShipping
      ? sameSize(open, open.orientation)
      : { sizeId: "4x6", orientation: "portrait" },
    wholePage: false,
  };
}
