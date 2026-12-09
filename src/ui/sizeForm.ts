/**
 * The logic behind the Size menu and the Custom size dialog, kept out of the
 * components so it can be tested.
 */

import type { LabelDocument } from "../core/document.ts";
import {
  CUSTOM_SIZE_ID,
  CUSTOM_SIZE_LIMITS,
  LABEL_SIZES,
  PRESET_SIZES,
  diameterText,
  documentGeometry,
  documentStock,
  sameStock,
  sizeExamples,
  sizeName,
  sizeUse,
  validateCustomSize,
  type CustomLabelSize,
  type LabelShape,
  type LabelSizeId,
  type Orientation,
  type StockSize,
} from "../core/label.ts";
import type { DisplayUnit } from "../core/units.ts";
import { formatNumber, t } from "../i18n/index.ts";
import { parseNumberDraft } from "./NumberInput.tsx";
import { stockSizeText } from "./stockSearch.ts";

/** Label sizes are entered in inches or millimetres; printer dots mean nothing before a DPI is chosen. */
export type SizeUnit = "in" | "mm";

export function sizeUnitFor(unit: DisplayUnit): SizeUnit {
  return unit === "mm" ? "mm" : "in";
}

const MM_PER_INCH = 25.4;

function fromInches(inches: number, unit: SizeUnit): number {
  return unit === "mm" ? Number((inches * MM_PER_INCH).toFixed(1)) : Number(inches.toFixed(3));
}

function toInches(value: number, unit: SizeUnit): number {
  return unit === "mm" ? value / MM_PER_INCH : value;
}

/** What the dialog's fields hold, as typed. */
export interface SizeForm {
  shape: LabelShape;
  width: string;
  height: string;
  radius: string;
}

/** The dialog prefilled with the label as it is on screen now. */
export function formFromDocument(
  doc: Pick<LabelDocument, "sizeId" | "customSize" | "orientation" | "dpi">,
  unit: SizeUnit,
): SizeForm {
  const geometry = documentGeometry(doc);
  const stock = documentStock(doc);
  return {
    shape: geometry.shape,
    width: String(fromInches(geometry.widthIn, unit)),
    height: String(fromInches(geometry.heightIn, unit)),
    radius: String(fromInches(stock.shape === "rect" ? (stock.cornerRadiusIn ?? 0) : 0, unit)),
  };
}

export type FormResult = { ok: true; size: CustomLabelSize } | { ok: false; reason: string };

/**
 * Read the dialog into on-screen stock, or say what to fix in the user's unit.
 * A round label takes its diameter from the width field. A decimal comma
 * works as well as a dot.
 */
export function readSizeForm(form: SizeForm, unit: SizeUnit): FormResult {
  const number = (text: string) => parseNumberDraft(text) ?? Number.NaN;
  const width = number(form.width);
  const height = form.shape === "round" ? width : number(form.height);
  const radius = form.shape === "round" || form.radius.trim() === "" ? 0 : number(form.radius);

  const { minIn, maxIn, maxShortIn } = CUSTOM_SIZE_LIMITS;
  const show = (inches: number) => `${formatNumber(fromInches(inches, unit))} ${unit}`;
  const shape = form.shape;

  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return { ok: false, reason: t("library.customSize.form.notNumbers", { shape }) };
  }
  const widthIn = toInches(width, unit);
  const heightIn = toInches(height, unit);
  // A hair of slack so 12.7 mm (exactly 0.5 in, after rounding) is accepted.
  const slack = 1e-3;
  if (Math.min(widthIn, heightIn) < minIn - slack || Math.max(widthIn, heightIn) > maxIn + slack) {
    return {
      ok: false,
      reason: t("library.customSize.form.range", { shape, min: show(minIn), max: show(maxIn) }),
    };
  }
  if (Math.min(widthIn, heightIn) > maxShortIn + slack) {
    return {
      ok: false,
      reason: t("library.customSize.form.shortSide", { max: show(maxShortIn) }),
    };
  }
  const clamp = (inches: number) => Math.min(maxIn, Math.max(minIn, inches));
  const size: CustomLabelSize = {
    shape: form.shape,
    widthIn: clamp(widthIn),
    heightIn: clamp(heightIn),
  };
  if (form.shape === "rect" && radius !== 0) {
    const radiusIn = toInches(radius, unit);
    const most = Math.min(size.widthIn, size.heightIn) / 2;
    if (!Number.isFinite(radius) || radiusIn < 0 || radiusIn > most + slack) {
      return {
        ok: false,
        reason: t("library.customSize.form.radius", { max: show(most) }),
      };
    }
    size.cornerRadiusIn = Math.min(most, radiusIn);
  }
  // The same check a file import gets; the messages above are just friendlier.
  const checked = validateCustomSize(size);
  return checked.ok
    ? checked
    : { ok: false, reason: t("library.customSize.form.unusable", { reason: checked.reason }) };
}

/** Stock as seen on screen at `orientation`: a 4x6 turned wide is 6 x 4. */
export function onScreen(stock: StockSize, orientation: Orientation): CustomLabelSize {
  const swap = orientation === "landscape";
  const { cornerRadiusIn, shape } = stock;
  return {
    shape,
    widthIn: swap ? stock.heightIn : stock.widthIn,
    heightIn: swap ? stock.widthIn : stock.heightIn,
    ...(cornerRadiusIn ? { cornerRadiusIn } : {}),
  };
}

/*
 * ---------------------------------------------------------------------------
 * Recently used custom sizes.
 * ---------------------------------------------------------------------------
 */

export const RECENT_SIZES_LIMIT = 5;

/** `stock` moved to the front of `recent`, without duplicates, capped. */
export function rememberSize(
  recent: readonly CustomLabelSize[],
  stock: CustomLabelSize,
): CustomLabelSize[] {
  return [stock, ...recent.filter((s) => !sameStock(s, stock))].slice(0, RECENT_SIZES_LIMIT);
}

/** Whatever valid sizes a stored list holds; anything else is dropped. */
export function parseRecentSizes(raw: unknown): CustomLabelSize[] {
  if (!Array.isArray(raw)) return [];
  const sizes: CustomLabelSize[] = [];
  for (const entry of raw) {
    const result = validateCustomSize(entry);
    if (result.ok) sizes.push(result.size);
  }
  return sizes.slice(0, RECENT_SIZES_LIMIT);
}

/*
 * ---------------------------------------------------------------------------
 * The Size menu.
 * ---------------------------------------------------------------------------
 */

/** Value of the option that opens the Custom size dialog. */
export const CUSTOM_OPTION = "custom-dialog";

/** Value of the option that opens the stock library. */
export const LIBRARY_OPTION = "library-dialog";

export interface SizeOption {
  value: string;
  label: string;
  /**
   * The size alone ('4" x 6"'), for the closed menu where the toolbar has no
   * room for the use as well. Presets only; custom sizes are only a size.
   */
  short?: string;
  /** Where a preset is used, as a tooltip. */
  title?: string;
}

export interface SizeMenu {
  presets: SizeOption[];
  /** Recently used custom sizes, plus the open label's own if it is custom. */
  custom: SizeOption[];
  /** The open label's stock when it came from the library (a DYMO roll, an Avery sheet). */
  library: SizeOption[];
  /** Which option is the open label. */
  value: string;
}

/**
 * Options for the Size menu, named as they would be on screen at the label's
 * current orientation: on a label turned wide, 4x6 reads 6" x 4".
 */
/**
 * A size name tightened for the toolbar's Size menu: '2.25" x 1.25"' reads
 * '2¼x1¼"', the way suppliers list it, and "80 x 150 mm" reads "80x150mm".
 * Round stock keeps its "round". Takes a decimal comma as well as a dot, as
 * sizes are written in the current language.
 */
export function compactSizeName(name: string): string {
  return name
    .replace(/(\d+)[.,]25"/g, '$1¼"')
    .replace(/(\d+)[.,]5"/g, '$1½"')
    .replace(/(\d+)[.,]75"/g, '$1¾"')
    .replace(/" x /, "x")
    .replace(/^([\d.,]+) x ([\d.,]+) mm$/, "$1x$2mm");
}

export function sizeMenu(
  doc: Pick<LabelDocument, "sizeId" | "customSize" | "orientation">,
  recent: readonly CustomLabelSize[],
): SizeMenu {
  // Led by what the stock is for: plenty of people know they are printing a
  // shipping label without knowing it is 4" x 6".
  const presets = PRESET_SIZES.map((size) => ({
    value: size.id,
    // Thin spaces round the dot: the closed menu is tight even at 1440px.
    // Beside a use, a round stock's "round" goes without saying.
    label: `${sizeUse(size)}\u2009·\u2009${compactSizeName(
      size.shape === "round" ? diameterText(size) : sizeName(size, doc.orientation),
    )}`,
    short: compactSizeName(sizeName(size, doc.orientation)),
    title: sizeExamples(size),
  }));
  const custom = recent.map((stock, index) => ({
    value: `recent:${index}`,
    label: sizeName(stock, doc.orientation),
  }));

  const own = LABEL_SIZES.find((size) => size.id === doc.sizeId);
  const library =
    own && !PRESET_SIZES.some((size) => size.id === own.id)
      ? [
          {
            value: own.id,
            label: `${own.label}\u2009·\u2009${stockSizeText(own)}`,
            short: own.label,
            title: sizeUse(own),
          },
        ]
      : [];

  let value: string = doc.sizeId;
  if (doc.sizeId === CUSTOM_SIZE_ID && doc.customSize) {
    const own = doc.customSize;
    const index = recent.findIndex((stock) => sameStock(stock, own));
    if (index >= 0) {
      value = `recent:${index}`;
    } else {
      value = "current";
      custom.unshift({ value, label: sizeName(own, doc.orientation) });
    }
  }
  return { presets, custom, library, value };
}

/** What choosing `value` in the Size menu means. */
export type SizeMenuChoice =
  | { kind: "preset"; sizeId: LabelSizeId }
  | { kind: "custom"; stock: CustomLabelSize }
  | { kind: "dialog" }
  | { kind: "library" }
  | { kind: "none" };

export function readSizeMenu(value: string, recent: readonly CustomLabelSize[]): SizeMenuChoice {
  if (value === CUSTOM_OPTION) return { kind: "dialog" };
  if (value === LIBRARY_OPTION) return { kind: "library" };
  const preset = LABEL_SIZES.find((size) => size.id === value);
  if (preset) return { kind: "preset", sizeId: preset.id };
  const match = /^recent:(\d+)$/.exec(value);
  const stock = match ? recent[Number(match[1])] : undefined;
  return stock ? { kind: "custom", stock } : { kind: "none" };
}
