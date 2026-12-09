/**
 * GS1 element strings -- "(01)09506000134352(17)251231(10)ABC123" -- shared
 * by ITF-14 and GS1-128: the mod-10 check digit, and parsing and validating
 * the bracketed Application Identifier form people copy from a spec sheet.
 *
 * Validation is deliberately strict for the identifiers that carry check
 * digits or dates (a mistyped GTIN that still prints is the expensive kind of
 * mistake) and permissive for identifiers this table does not know: any 2-4
 * digit AI with GS1-legal data is encoded, so a rare one is not refused.
 */

import { t } from "../../i18n/index.ts";

/** The GS1 mod-10 check digit of `digits`: weights 3,1,3... from the right. */
export function gs1CheckDigit(digits: string): number {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    const fromRight = digits.length - 1 - i;
    sum += Number(digits[i]) * (fromRight % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

/** Why the last digit of `digits` is the wrong check digit, or null. */
export function checkDigitError(digits: string): string | null {
  const expected = gs1CheckDigit(digits.slice(0, -1));
  const actual = Number(digits[digits.length - 1]);
  return expected === actual
    ? null
    : t("inspector.barcode.error.checkDigit", {
        expected: String(expected),
        actual: String(actual),
      });
}

/** What an AI's data must look like. `n` digits, `x` GS1 characters. */
interface AiSpec {
  kind: "n" | "x";
  /** Exact length when `fixed`, otherwise the maximum. */
  length: number;
  fixed: boolean;
  check?: boolean;
  date?: boolean;
  title: string;
}

const n = (length: number, title: string, extra: Partial<AiSpec> = {}): AiSpec => ({
  kind: "n",
  length,
  fixed: true,
  title,
  ...extra,
});
const x = (length: number, title: string): AiSpec => ({ kind: "x", length, fixed: false, title });
const nv = (length: number, title: string): AiSpec => ({ kind: "n", length, fixed: false, title });

const KNOWN: Record<string, AiSpec> = {
  "00": n(18, "SSCC", { check: true }),
  "01": n(14, "GTIN", { check: true }),
  "02": n(14, "GTIN of contents", { check: true }),
  "10": x(20, "Batch/lot"),
  "11": n(6, "Production date", { date: true }),
  "12": n(6, "Due date", { date: true }),
  "13": n(6, "Packaging date", { date: true }),
  "15": n(6, "Best before", { date: true }),
  "16": n(6, "Sell by", { date: true }),
  "17": n(6, "Expiry date", { date: true }),
  "20": n(2, "Variant"),
  "21": x(20, "Serial number"),
  "22": x(20, "Consumer product variant"),
  "30": nv(8, "Count"),
  "37": nv(8, "Count of trade items"),
  "240": x(30, "Additional product id"),
  "241": x(30, "Customer part number"),
  "250": x(30, "Secondary serial number"),
  "400": x(30, "Customer's order number"),
  "401": x(30, "Consignment number"),
  "402": n(17, "Shipment id", { check: true }),
  "403": x(30, "Routing code"),
  "410": n(13, "Ship to GLN", { check: true }),
  "411": n(13, "Bill to GLN", { check: true }),
  "412": n(13, "Purchased from GLN", { check: true }),
  "413": n(13, "Ship for GLN", { check: true }),
  "414": n(13, "Location GLN", { check: true }),
  "415": n(13, "Invoicing party GLN", { check: true }),
  "420": x(20, "Ship to postal code"),
  "422": n(3, "Country of origin"),
  "7003": n(10, "Expiry date and time"),
  "8005": n(6, "Price per unit"),
};

/**
 * AIs whose data has a predefined length, by their first two digits -- the
 * table every GS1 decoder uses to split a string without separators. Only
 * these may be followed by another AI without an FNC1 between them.
 */
const PREDEFINED: Record<string, number> = {
  "00": 18,
  "01": 14,
  "02": 14,
  "03": 14,
  "04": 16,
  "11": 6,
  "12": 6,
  "13": 6,
  "14": 6,
  "15": 6,
  "16": 6,
  "17": 6,
  "18": 6,
  "19": 6,
  "20": 2,
  "31": 6,
  "32": 6,
  "33": 6,
  "34": 6,
  "35": 6,
  "36": 6,
  "41": 13,
};

/** The 82 characters GS1 allows in alphanumeric data (ISO 646 invariant subset). */
const GS1_CHARS = /^[!"%&'()*+,\-./0-9:;<=>?A-Z_a-z]*$/;

function specFor(ai: string): AiSpec | null {
  const known = KNOWN[ai];
  if (known) return known;
  // Measures (310n-369n): six digits, n giving the decimal point.
  if (/^3[1-6]\d\d$/.test(ai)) return n(6, `AI ${ai}`);
  return null;
}

export interface Gs1Field {
  ai: string;
  data: string;
}

export type Gs1Parse = { ok: true; fields: Gs1Field[] } | { ok: false; error: string };

/** Parse and validate "(AI)data(AI)data...". */
export function parseGs1(value: string): Gs1Parse {
  const text = value.trim();
  if (!text.startsWith("(")) {
    return {
      ok: false,
      error: t("inspector.barcode.error.gs1Brackets"),
    };
  }
  const fields: Gs1Field[] = [];
  const pattern = /\((\d{2,4})\)([^()]*)/y;
  let at = 0;
  while (at < text.length) {
    pattern.lastIndex = at;
    const match = pattern.exec(text);
    if (!match)
      return {
        ok: false,
        error: t("inspector.barcode.error.gs1Unreadable", { text: text.slice(at, at + 12) }),
      };
    at = pattern.lastIndex;
    const ai = match[1]!;
    const data = match[2]!;
    const error = fieldError(ai, data);
    if (error) return { ok: false, error };
    fields.push({ ai, data });
  }
  if (fields.length === 0) return { ok: false, error: t("inspector.barcode.error.gs1NoAis") };
  return { ok: true, fields };
}

function fieldError(ai: string, data: string): string | null {
  if (data.length === 0) return t("inspector.barcode.error.gs1NoData", { ai });
  if (!GS1_CHARS.test(data)) return t("inspector.barcode.error.gs1BadChar", { ai });
  const spec = specFor(ai);
  const predefined = PREDEFINED[ai.slice(0, 2)];
  if (!spec) {
    if (predefined !== undefined && data.length !== predefined) {
      return t("inspector.barcode.error.gs1Chars", {
        ai,
        length: String(predefined),
        got: String(data.length),
      });
    }
    return data.length > 90 ? t("inspector.barcode.error.gs1AiTooLong", { ai }) : null;
  }
  // GS1's data titles ("GTIN", "Batch/lot") stay in English: they are the
  // standard's names, printed beside the AI number.
  const name = `(${ai}) ${spec.title}`;
  if (spec.kind === "n" && !/^\d+$/.test(data)) {
    return t("inspector.barcode.error.digitsOnly", { name });
  }
  if (spec.fixed && data.length !== spec.length) {
    return t("inspector.barcode.error.gs1Digits", {
      name,
      length: String(spec.length),
      got: String(data.length),
    });
  }
  if (!spec.fixed && data.length > spec.length) {
    return t("inspector.barcode.error.gs1MaxChars", {
      name,
      length: String(spec.length),
      got: String(data.length),
    });
  }
  if (spec.check) {
    const error = checkDigitError(data);
    if (error) return t("inspector.barcode.error.gs1FieldError", { name, error });
  }
  if (spec.date) {
    const month = Number(data.slice(2, 4));
    const day = Number(data.slice(4, 6));
    // Day 00 is legal: it means "end of the month".
    if (month < 1 || month > 12 || day > 31) {
      return t("inspector.barcode.error.gs1Date", { name, data });
    }
  }
  return null;
}

/** Whether an AI is followed by data of a predefined length, so needs no separator. */
export function hasPredefinedLength(ai: string): boolean {
  return PREDEFINED[ai.slice(0, 2)] !== undefined;
}
