/**
 * Finding stock in the library: by part number ("5160", "dk1201"), brand,
 * use ("address", "shipping") or size ("4x6", "62mm").
 */

import {
  LABEL_SIZES,
  sizeExamples,
  sizeUse,
  stockFamily,
  type LabelSize,
  type StockFamily,
} from "../core/label.ts";
import { formatNumber, t, type MessageId } from "../i18n/index.ts";
import { en } from "../i18n/en/index.ts";

const MM_PER_INCH = 25.4;

export type FamilyFilter = StockFamily | "all";

/** The library's shelves, in the order the filter offers them; names are message ids. */
export const FAMILIES: readonly { id: FamilyFilter; label: MessageId; hint?: MessageId }[] = [
  { id: "all", label: "library.family.all" },
  { id: "thermal", label: "library.family.thermal", hint: "library.family.thermal.hint" },
  { id: "dymo", label: "library.family.dymo" },
  { id: "brother", label: "library.family.brother" },
  { id: "letter", label: "library.family.letter", hint: "library.family.letter.hint" },
  { id: "a4", label: "library.family.a4", hint: "library.family.a4.hint" },
  { id: "receipt", label: "library.family.receipt" },
];

function trim(value: number, places: number): string {
  return String(Number(value.toFixed(places)));
}

/** `value` rounded to `places`, in the current language's notation. */
function shown(value: number, places: number): string {
  return formatNumber(Number(value.toFixed(places)));
}

/** Whether a stock is sold in millimetres: A4 sheets, Brother, receipt rolls, metric DYMO. */
function metric(size: LabelSize): boolean {
  const family = stockFamily(size);
  if (family === "a4" || family === "brother" || family === "receipt") return true;
  if (family === "letter") return false;
  // Sold in inches: whole hundredths (1.08) or fractions down to 1/16 (2-5/16).
  const inchy = (inches: number) =>
    [48, 100].some((n) => Math.abs(inches * n - Math.round(inches * n)) < 1e-6);
  return !(inchy(size.widthIn) && inchy(size.heightIn));
}

/**
 * A stock's size as its maker sells it: 2.625" x 1" for an Avery 5160 (not
 * 66.7 x 25.4 mm), 62 x 29 mm for a Brother DK-1209. Width first.
 */
export function stockSizeText(size: LabelSize): string {
  if (size.shape === "round") {
    return t("library.size.round", {
      size: metric(size)
        ? `${shown(size.widthIn * MM_PER_INCH, 1)} mm`
        : `${shown(size.widthIn, 3)}"`,
    });
  }
  if (metric(size)) {
    const w = shown(size.widthIn * MM_PER_INCH, 1);
    return size.continuous
      ? t("library.stock.mmWide", { width: w })
      : `${w} x ${shown(size.heightIn * MM_PER_INCH, 1)} mm`;
  }
  return `${shown(size.widthIn, 3)}" x ${shown(size.heightIn, 3)}"`;
}

/**
 * Everything a search can match, normalised: the English words and the
 * current language's, so "shipping" and a part number work in every language.
 */
function haystack(size: LabelSize): string {
  const w = size.widthIn;
  const h = size.heightIn;
  const mm = (inches: number) => trim(inches * MM_PER_INCH, 0);
  const sizes = [
    `${trim(w, 3)}x${trim(h, 3)}`,
    `${trim(h, 3)}x${trim(w, 3)}`,
    `${mm(w)}x${mm(h)}`,
    `${mm(h)}x${mm(w)}`,
    `${mm(w)}mm`,
  ];
  const family = FAMILIES.find((f) => f.id === stockFamily(size));
  return normalise(
    [
      size.label,
      size.use,
      size.examples ?? "",
      sizeUse(size),
      sizeExamples(size) ?? "",
      size.brand ?? "",
      ...(size.codes ?? []),
      stockSizeText(size),
      family ? `${en[family.label]} ${t(family.label)}` : "",
      family?.hint ? `${en[family.hint]} ${t(family.hint)}` : "",
      size.sheet ? `sheet ${size.sheet.paper}` : "roll",
      ...sizes,
    ].join(" "),
  );
}

/** Lower case, with the separators people type or skip in part numbers gone. */
function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/["”″]/g, "")
    .replace(/(\d)\s*[x×]\s*(\d)/g, "$1x$2")
    .replace(/(\d)\s+mm/g, "$1mm")
    .replace(/([a-z]+)[-\s]?(\d)/g, "$1$2");
}

/** Stocks matching every word of `query`, in `family`, in library order. */
export function searchStock(query: string, family: FamilyFilter = "all"): LabelSize[] {
  const words = normalise(query).split(/\s+/).filter(Boolean);
  return LABEL_SIZES.filter((size) => {
    if (family !== "all" && stockFamily(size) !== family) return false;
    const text = haystack(size);
    return words.every((word) => text.includes(word));
  });
}
