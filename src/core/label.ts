/**
 * Label stock sizes and orientation.
 *
 * A document's stock is either a named preset (`sizeId`) or, with sizeId
 * "custom", whatever the user measured (`customSize`). Both reduce to the same
 * description -- shape plus nominal inches -- so everything downstream asks
 * documentGeometry() and never cares which kind it was.
 *
 * "Canvas rotation" is an orientation toggle: it swaps width and height, so 4x6
 * becomes 6x4. It changes the *output* dimensions, not just the editing view.
 */

import {
  LIBRARY_SIZES,
  type LibrarySizeId,
  type SheetLayout,
  type StockFamily,
} from "./stockLibrary.ts";
import { DPI, inToPx } from "./units.ts";
// Names and validation messages reach the screen as they are, so they are
// written in the current language (see src/i18n). English stays the source.
import { formatNumber, isMessageId, t } from "../i18n/index.ts";

export { LIBRARY_SIZES, type SheetLayout, type StockFamily };

const MM_PER_INCH = 25.4;

/** The everyday presets in the Size menu. */
export type PresetSizeId =
  | "4x6"
  | "4x4"
  | "4x3"
  | "3x2"
  | "2.25x1.25"
  | "2x1"
  | "1.5x1"
  | "1x1"
  | "round108"
  | "round144"
  | "receipt80"
  | "receipt58";
/** Any named stock: an everyday preset, or one from the stock library (stockLibrary.ts). */
export type LabelSizeId = PresetSizeId | LibrarySizeId;
export type Orientation = "portrait" | "landscape";

/** sizeId of a document whose stock is described by its `customSize`. */
export const CUSTOM_SIZE_ID = "custom" as const;

/**
 * What a document's `sizeId` may hold. Deliberately NOT accepted by
 * resolveGeometry(): a custom id means nothing without its dimensions, so code
 * holding a document must go through documentGeometry(), and the type checker
 * says so.
 */
export type DocumentSizeId = LabelSizeId | typeof CUSTOM_SIZE_ID;

/**
 * Round stock is still described by a bounding box -- the printer feeds a
 * rectangular area and the die-cut is circular within it. What changes is that
 * anything outside the circle must not be printed, because it would land on the
 * backing rather than the label.
 */
export type LabelShape = "rect" | "round";

/**
 * Physical stock: the part of a size that is not a name.
 *
 * Dimensions are as the stock comes off the roll, i.e. in the "portrait"
 * orientation: `widthIn` runs across the printhead.
 */
export interface StockSize {
  shape: LabelShape;
  widthIn: number;
  heightIn: number;
  /**
   * Die-cut corner radius of rectangular stock. Ink in the cut-away corners
   * lands on the liner, so it is clipped like the outside of a round label.
   * Absent or 0 means square corners; ignored for round stock.
   */
  cornerRadiusIn?: number;
}

/** Stock the user measured, stored on the document as `customSize`. */
export type CustomLabelSize = StockSize;

export interface LabelSize extends StockSize {
  id: LabelSizeId;
  /** Name in the nominal orientation. Prefer sizeName(), which follows orientation. */
  label: string;
  /**
   * What the stock is for, in words a person shopping for labels uses
   * ("Shipping label"). Many people know what they are printing but not
   * that a shipping label is 4" x 6", so the Size menu leads with this.
   * Kept short: it shares the toolbar's one row at 1280px with the size.
   */
  use: string;
  /** Where the size turns up, for a tooltip; omitted when the use says it all. */
  examples?: string;
  /** Which shelf of the stock library it is on. */
  family?: StockFamily;
  /** The maker, for stock sold by part number ("DYMO"). */
  brand?: string;
  /** Part numbers and words to find it by in the stock library. */
  codes?: readonly string[];
  /** For sheet stock: where every label sits on the page. */
  sheet?: SheetLayout;
  /** A continuous roll, whose length is only a starting point. */
  continuous?: boolean;
  /** Width the printhead reaches, centred, when less than the stock's (Brother DK). */
  printableWidthIn?: number;
  /** Die-cut stock the printer leaves unprinted at each end, along the roll (Brother DK). */
  endMarginIn?: number;
}

/**
 * NOTE ON THE ROUND SIZES: these correspond to the Rollo driver's `Round108`
 * and `Round144` media options, read as 1.08in and 1.44in diameters. That
 * reading is inferred from the option names and has NOT been checked against
 * physical stock -- verify with calipers before trusting it for a real print
 * run, and correct the numbers here if they are wrong.
 *
 * The rectangular presets are the common thermal stocks, width across the
 * printhead first, the way suppliers list them. Their ids are persisted in
 * saved documents: never rename or remove one. The Zebra part numbers are
 * Z-Perform 2000D rolls in the ZipShip Supplies Catalog (effective
 * 2026-02-20), p. 32, so a search for one finds its size.
 */
export const PRESET_SIZES: readonly (LabelSize & { id: PresetSizeId })[] = [
  {
    id: "4x6",
    label: '4" x 6"',
    use: "Shipping label",
    examples: "USPS, UPS, FedEx, DHL and marketplace shipping labels",
    family: "thermal",
    codes: ["Zebra", "10010034", "direct thermal"],
    shape: "rect",
    widthIn: 4,
    heightIn: 6,
  },
  {
    id: "4x4",
    label: '4" x 4"',
    use: "Square label",
    family: "thermal",
    codes: ["Zebra", "10010033", "direct thermal"],
    shape: "rect",
    widthIn: 4,
    heightIn: 4,
  },
  { id: "4x3", label: '4" x 3"', use: "Box label", shape: "rect", widthIn: 4, heightIn: 3 },
  {
    id: "3x2",
    label: '3" x 2"',
    use: "Product label",
    examples: "Product, shelf and storage labels",
    family: "thermal",
    codes: ["Zebra", "10010029", "direct thermal"],
    shape: "rect",
    widthIn: 3,
    heightIn: 2,
  },
  {
    id: "2.25x1.25",
    label: '2.25" x 1.25"',
    use: "Barcode label",
    examples: "Amazon FNSKU, UPC and inventory barcode labels",
    family: "thermal",
    codes: ["Zebra", "10015781", "direct thermal"],
    shape: "rect",
    widthIn: 2.25,
    heightIn: 1.25,
  },
  {
    id: "2x1",
    label: '2" x 1"',
    use: "Price label",
    examples: "Price, SKU and small barcode labels",
    family: "thermal",
    codes: ["Zebra", "10010028", "direct thermal"],
    shape: "rect",
    widthIn: 2,
    heightIn: 1,
  },
  { id: "1.5x1", label: '1.5" x 1"', use: "Mini label", shape: "rect", widthIn: 1.5, heightIn: 1 },
  { id: "1x1", label: '1" x 1"', use: "Square sticker", shape: "rect", widthIn: 1, heightIn: 1 },
  {
    id: "round108",
    label: '1.08" round',
    use: "Round sticker",
    shape: "round",
    widthIn: 1.08,
    heightIn: 1.08,
  },
  {
    id: "round144",
    label: '1.44" round',
    use: "Round seal",
    examples: "Seals, logo stickers and packaging",
    shape: "round",
    widthIn: 1.44,
    heightIn: 1.44,
  },
  /*
   * Receipt paper is a continuous roll: its width is fixed and its length is
   * whatever the receipt needs, so these lengths are only starting points
   * (Custom size changes them). The printhead is narrower than the paper --
   * see RECEIPT_ROLLS.
   */
  {
    id: "receipt80",
    label: "80 x 150 mm",
    use: "Receipt",
    examples: '80 mm (3⅛") receipt rolls: shop, POS and kitchen printers. Any length: Custom size…',
    shape: "rect",
    widthIn: 80 / MM_PER_INCH,
    heightIn: 150 / MM_PER_INCH,
  },
  {
    id: "receipt58",
    label: "58 x 100 mm",
    use: "Small receipt",
    examples:
      '58 mm (2¼") receipt rolls: portable, card-terminal and pocket printers. Any length: Custom size…',
    shape: "rect",
    widthIn: 58 / MM_PER_INCH,
    heightIn: 100 / MM_PER_INCH,
  },
];

/**
 * Every named stock: the everyday presets, then the stock library. The Size
 * menu lists the presets; the library is searched (see the Size menu's
 * "Browse label stock…").
 */
export const LABEL_SIZES: readonly LabelSize[] = [...PRESET_SIZES, ...LIBRARY_SIZES];

/**
 * Receipt rolls and how much of each the printhead reaches. An 80 mm printer
 * prints 72 mm (576 dots at 203 DPI) and a 58 mm one 48 mm (384 dots), centred,
 * so a band down each side never prints. Matched on the stock's width (across
 * the printhead), so a receipt given another length under Custom size keeps
 * its margins.
 */
export const RECEIPT_ROLLS: readonly { widthMm: number; printableMm: number }[] = [
  { widthMm: 80, printableMm: 72 },
  { widthMm: 58, printableMm: 48 },
];

/**
 * Width of the band down each side that never prints, in inches: a receipt's,
 * or that of named stock whose printer stops short of its edges (Brother DK,
 * see printableWidthIn); 0 for every other stock.
 */
export function unprintableSideIn(stock: StockSize): number {
  if (stock.shape !== "rect") return 0;
  const printableIn = "printableWidthIn" in stock ? (stock.printableWidthIn as number) : undefined;
  if (printableIn !== undefined) return Math.max(0, (stock.widthIn - printableIn) / 2);
  const widthMm = stock.widthIn * MM_PER_INCH;
  const roll = RECEIPT_ROLLS.find((r) => Math.abs(r.widthMm - widthMm) < 0.5);
  return roll ? (roll.widthMm - roll.printableMm) / 2 / MM_PER_INCH : 0;
}

/**
 * Depth of the band at each end of the label, along the roll, that never
 * prints, in inches: Brother's die-cut DK labels (see endMarginIn); 0 for
 * every other stock.
 */
export function unprintableEndIn(stock: StockSize): number {
  if (stock.shape !== "rect") return 0;
  return "endMarginIn" in stock ? (stock.endMarginIn as number) : 0;
}

/** Which shelf of the stock library a named stock is on. */
export function stockFamily(size: LabelSize): StockFamily {
  return size.family ?? (size.id.startsWith("receipt") ? "receipt" : "thermal");
}

/** Where the labels sit on the sheet, for sheet stock; null for rolls and custom stock. */
export function stockSheet(stock: StockSize): SheetLayout | null {
  return "sheet" in stock && stock.sheet ? (stock.sheet as SheetLayout) : null;
}

/** The sheet layout a document prints onto, or null when it prints label by label. */
export function documentSheet(doc: SizedDocument): SheetLayout | null {
  return stockSheet(documentStock(doc));
}

export function isLabelSizeId(value: unknown): value is LabelSizeId {
  return LABEL_SIZES.some((s) => s.id === value);
}

export function getLabelSize(id: LabelSizeId): LabelSize {
  const size = LABEL_SIZES.find((s) => s.id === id);
  if (!size) throw new Error(`Unknown label size: ${id}`);
  return size;
}

/**
 * What a stock is for ("Shipping label"), in the current language. The
 * English `use` stays on the size for search, so "shipping" finds it in any
 * language.
 */
export function sizeUse(size: Pick<LabelSize, "id" | "use">): string {
  const id = `library.size.${size.id}.use`;
  return isMessageId(id) ? t(id) : size.use;
}

/** Where a stock turns up, in the current language, for a tooltip. */
export function sizeExamples(size: Pick<LabelSize, "id" | "examples">): string | undefined {
  if (size.examples === undefined) return undefined;
  const id = `library.size.${size.id}.examples`;
  return isMessageId(id) ? t(id) : size.examples;
}

/** What a document's stock is for ("Shipping label"), or null for custom stock. */
export function stockUse(doc: Pick<SizedDocument, "sizeId">): string | null {
  return isLabelSizeId(doc.sizeId) ? sizeUse(getLabelSize(doc.sizeId)) : null;
}

/** The fields of a document that say what stock it is for. */
export interface SizedDocument {
  sizeId: DocumentSizeId;
  customSize?: CustomLabelSize;
}

/** The stock a document is for, preset or custom. */
export function documentStock(doc: SizedDocument): StockSize {
  if (doc.sizeId !== CUSTOM_SIZE_ID) return getLabelSize(doc.sizeId);
  if (!doc.customSize) throw new Error('Document has sizeId "custom" but no customSize');
  return doc.customSize;
}

/** Resolved physical + pixel geometry for a label at a given orientation. */
export interface LabelGeometry {
  widthIn: number;
  heightIn: number;
  widthPx: number;
  heightPx: number;
  dpi: number;
  shape: LabelShape;
  /** Die-cut corner radius in device pixels; 0 for square corners and round stock. */
  cornerRadiusPx: number;
  /**
   * Bands along the left and right (X) and top and bottom (Y) edges, in
   * device pixels, that the printer never reaches: a receipt printhead is
   * narrower than its paper, and a Brother QL leaves 1.5 mm down each side
   * of DK stock and 3 mm at each end of a die-cut DK label. Both 0 for other
   * label stock. Which is which follows the orientation: the sides run along
   * the roll, the ends across it.
   */
  unprintableXPx: number;
  unprintableYPx: number;
}

function stockOf(size: LabelSizeId | StockSize): StockSize {
  return typeof size === "string" ? getLabelSize(size) : size;
}

/**
 * True when rotating the canvas would do anything.
 *
 * A round label is square-bounded, so an orientation toggle only spins the
 * contents while the page stays identical -- confusing rather than useful, so
 * the UI hides it.
 */
export function supportsOrientation(size: LabelSizeId | StockSize): boolean {
  const stock = stockOf(size);
  // A sheet's labels are fixed on the page; turning one would not fit its slot.
  if (stockSheet(stock)) return false;
  return stock.shape !== "round" && stock.widthIn !== stock.heightIn;
}

export function resolveGeometry(
  size: LabelSizeId | StockSize,
  orientation: Orientation,
  dpi: number = DPI,
): LabelGeometry {
  const stock = stockOf(size);
  const swap = orientation === "landscape";
  const widthIn = swap ? stock.heightIn : stock.widthIn;
  const heightIn = swap ? stock.widthIn : stock.heightIn;
  const widthPx = inToPx(widthIn, dpi);
  const heightPx = inToPx(heightIn, dpi);
  const radiusIn = stock.shape === "rect" ? (stock.cornerRadiusIn ?? 0) : 0;
  const sidePx = inToPx(unprintableSideIn(stock), dpi);
  const endPx = inToPx(unprintableEndIn(stock), dpi);
  return {
    widthIn,
    heightIn,
    widthPx,
    heightPx,
    dpi,
    shape: stock.shape,
    cornerRadiusPx: Math.min(inToPx(radiusIn, dpi), Math.floor(Math.min(widthPx, heightPx) / 2)),
    unprintableXPx: swap ? endPx : sidePx,
    unprintableYPx: swap ? sidePx : endPx,
  };
}

/** True when part of the stock's rectangle never prints: a die-cut, or side bands. */
export function hasUnprintableArea(geometry: LabelGeometry): boolean {
  return (
    geometry.shape === "round" ||
    geometry.cornerRadiusPx > 0 ||
    geometry.unprintableXPx > 0 ||
    geometry.unprintableYPx > 0
  );
}

/** Geometry of the label a document is for, at its orientation and DPI. */
export function documentGeometry(
  doc: SizedDocument & { orientation: Orientation; dpi: number },
): LabelGeometry {
  return resolveGeometry(documentStock(doc), doc.orientation, doc.dpi);
}

/*
 * ---------------------------------------------------------------------------
 * Names.
 * ---------------------------------------------------------------------------
 */

/** Whole hundredths of an inch, as stock is sold in inches. */
function isInchy(inches: number): boolean {
  return Math.abs(inches * 100 - Math.round(inches * 100)) < 1e-6;
}

/** `value` rounded to `places`, written the current language's way (2.25, or 2,25). */
function shown(value: number, places: number): string {
  return formatNumber(Number(value.toFixed(places)));
}

/**
 * The unit a stock is best described in, and its sides in that unit: inches
 * where it is sold in inches, millimetres where it was measured in them.
 */
export function stockDimensions(
  widthIn: number,
  heightIn: number,
): { unit: "in" | "mm"; width: string; height: string } {
  if (isInchy(widthIn) && isInchy(heightIn)) {
    return { unit: "in", width: shown(widthIn, 2), height: shown(heightIn, 2) };
  }
  return {
    unit: "mm",
    width: shown(widthIn * MM_PER_INCH, 1),
    height: shown(heightIn * MM_PER_INCH, 1),
  };
}

/**
 * Dimensions as a person would write them: 4" x 6", or 50 x 30 mm for stock
 * measured in millimetres rather than 1.969" x 1.181".
 */
export function formatDimensions(widthIn: number, heightIn: number): string {
  const { unit, width, height } = stockDimensions(widthIn, heightIn);
  return unit === "in" ? `${width}" x ${height}"` : `${width} x ${height} mm`;
}

/** A round stock's diameter as it is sold: 1.08", or 27.4 mm. */
export function diameterText(stock: StockSize): string {
  return isInchy(stock.widthIn)
    ? `${shown(stock.widthIn, 2)}"`
    : `${shown(stock.widthIn * MM_PER_INCH, 1)} mm`;
}

/**
 * The name of a stock as it will be on screen: a 4x6 turned wide reads
 * 6" x 4", never 4" x 6". Round stock reads by its diameter.
 */
export function sizeName(size: LabelSizeId | StockSize, orientation: Orientation): string {
  const stock = stockOf(size);
  if (stock.shape === "round") return t("library.size.round", { size: diameterText(stock) });
  const swap = orientation === "landscape";
  const name = formatDimensions(
    swap ? stock.heightIn : stock.widthIn,
    swap ? stock.widthIn : stock.heightIn,
  );
  const radius = stock.cornerRadiusIn ?? 0;
  return radius > 0 ? t("library.size.rounded", { size: name }) : name;
}

/*
 * ---------------------------------------------------------------------------
 * Custom sizes.
 * ---------------------------------------------------------------------------
 */

/**
 * Limits on custom stock. Each side 0.5-12 in, and the short side no more than
 * 8 in, the widest printhead in common use: the stock has to fit across the
 * printer one way round or the other.
 */
export const CUSTOM_SIZE_LIMITS = {
  minIn: 0.5,
  maxIn: 12,
  maxShortIn: 8,
} as const;

export type CustomSizeResult = { ok: true; size: CustomLabelSize } | { ok: false; reason: string };

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Check a custom size, from the dialog or from an untrusted file.
 *
 * Returns a canonical copy -- only the known fields, a round label square, and
 * a zero radius dropped -- so two equal sizes compare equal.
 */
export function validateCustomSize(raw: unknown): CustomSizeResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, reason: t("library.customSize.notObject") };
  }
  const value = raw as Record<string, unknown>;
  const { minIn, maxIn, maxShortIn } = CUSTOM_SIZE_LIMITS;

  if (value.shape !== "rect" && value.shape !== "round") {
    return { ok: false, reason: t("library.customSize.badShape") };
  }
  if (!finite(value.widthIn) || !finite(value.heightIn)) {
    return { ok: false, reason: t("library.customSize.notNumbers") };
  }

  const widthIn = value.widthIn;
  const heightIn = value.shape === "round" ? widthIn : value.heightIn;
  if (value.shape === "round" && widthIn !== value.heightIn) {
    return { ok: false, reason: t("library.customSize.roundNotSquare") };
  }
  for (const side of [widthIn, heightIn]) {
    if (side < minIn || side > maxIn) {
      return {
        ok: false,
        reason: t("library.customSize.sideRange", {
          min: minIn,
          max: maxIn,
          got: shown(side, 3),
        }),
      };
    }
  }
  if (Math.min(widthIn, heightIn) > maxShortIn) {
    return {
      ok: false,
      reason: t("library.customSize.shortSide", { max: maxShortIn }),
    };
  }

  const size: CustomLabelSize = { shape: value.shape, widthIn, heightIn };
  if (value.cornerRadiusIn !== undefined && value.shape === "rect") {
    const radius = value.cornerRadiusIn;
    if (!finite(radius) || radius < 0 || radius > Math.min(widthIn, heightIn) / 2) {
      return {
        ok: false,
        reason: t("library.customSize.radiusRange"),
      };
    }
    if (radius > 0) size.cornerRadiusIn = radius;
  }
  return { ok: true, size };
}

function same(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-6;
}

export function sameStock(a: StockSize, b: StockSize): boolean {
  return (
    a.shape === b.shape &&
    same(a.widthIn, b.widthIn) &&
    same(a.heightIn, b.heightIn) &&
    same(a.cornerRadiusIn ?? 0, b.cornerRadiusIn ?? 0)
  );
}

/** What a document's size fields become for a chosen stock. */
export interface SizeChoice {
  sizeId: DocumentSizeId;
  customSize?: CustomLabelSize;
  orientation: Orientation;
}

/**
 * Turn stock as seen on screen -- `widthIn` x `heightIn` at `orientation` --
 * into the fields a document stores.
 *
 * A custom size that is really a preset becomes that preset, turned whichever
 * way makes it match: entering 6 x 4 on a tall 4x6 label is choosing 4x6 wide,
 * not inventing a second 4x6. The current orientation wins a tie. Sheet stock
 * is never matched: choosing one changes how the label prints, so it is only
 * ever chosen by name.
 */
export function chooseStock(onScreen: StockSize, orientation: Orientation): SizeChoice {
  const other: Orientation = orientation === "portrait" ? "landscape" : "portrait";
  for (const candidate of [orientation, other]) {
    const swap = candidate === "landscape";
    const stock: StockSize = {
      ...onScreen,
      widthIn: swap ? onScreen.heightIn : onScreen.widthIn,
      heightIn: swap ? onScreen.widthIn : onScreen.heightIn,
    };
    const preset = LABEL_SIZES.find((size) => !size.sheet && sameStock(size, stock));
    if (preset) return { sizeId: preset.id, orientation: candidate };
  }
  const swap = orientation === "landscape";
  return {
    sizeId: CUSTOM_SIZE_ID,
    customSize: {
      ...onScreen,
      widthIn: swap ? onScreen.heightIn : onScreen.widthIn,
      heightIn: swap ? onScreen.widthIn : onScreen.heightIn,
    },
    orientation,
  };
}
