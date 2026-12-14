/**
 * The anonymous printer stats: every event the app may send, and for each the
 * only properties it may carry, with the values each may take.
 *
 * This list is the whole privacy promise in code. The browser builds events
 * from it (src/site/telemetry.ts), and the Worker that forwards them
 * (src/worker/ingest.ts) checks every event against it again and drops
 * anything else. Nothing here can hold free text: values are numbers in a
 * range, one of a fixed set of words, or (the stock and the build) a short
 * id made from a fixed alphabet. Never label content, names, barcode values,
 * file names or URLs.
 *
 * docs/telemetry.md lists the same events and fields for people; a test keeps
 * the two in step. Change both together.
 *
 * No imports beyond the error codes: the Worker bundles this file.
 */

import { PRINT_ERROR_CODES } from "../core/printErrors.ts";

/** What one property may hold. */
export type FieldSpec =
  | { readonly kind: "enum"; readonly values: readonly string[] }
  | { readonly kind: "int"; readonly min: number; readonly max: number }
  | { readonly kind: "id"; readonly pattern: RegExp };

const oneOf = <const V extends readonly string[]>(...values: V) =>
  ({ kind: "enum", values }) as const;
const int = (min: number, max: number) => ({ kind: "int", min, max }) as const;

/** A USB vendor or product id: 16 bits. */
const USB_ID = int(0, 0xffff);
const LANGUAGE = oneOf("tspl", "zpl", "escpos");
/** Whether the person picked the language or went with the suggestion. */
const LANGUAGE_SOURCE = oneOf("suggested", "chosen");
const DPI = int(100, 600);
/** Label sides, rounded to whole millimetres. */
const SIDE_MM = int(1, 400);
/**
 * The stock preset ids (src/core/label.ts PRESET_SIZES and
 * src/core/stockLibrary.ts), and "custom" for stock the person measured. A
 * test keeps this list in step with those.
 */
export const STOCK_IDS = [
  "4x6",
  "4x4",
  "4x3",
  "3x2",
  "2.25x1.25",
  "2x1",
  "1.5x1",
  "1x1",
  "round108",
  "round144",
  "receipt80",
  "receipt58",
  "dymo-30252",
  "dymo-99010",
  "dymo-99012",
  "dymo-30256",
  "dymo-30323",
  "dymo-30330",
  "dymo-30334",
  "dymo-30336",
  "dymo-1744907",
  "brother-dk1201",
  "brother-dk1208",
  "brother-dk1209",
  "brother-dk1202",
  "brother-dk2205",
  "brother-dk2210",
  "1.25x1",
  "avery-5160",
  "avery-5161",
  "avery-5162",
  "avery-5163",
  "avery-5164",
  "avery-5167",
  "avery-5195",
  "avery-22806",
  "avery-l7160",
  "avery-l7161",
  "avery-l7163",
  "avery-l7165",
  "avery-l7173",
  "custom",
] as const;
const STOCK = oneOf(...STOCK_IDS);
const RESULT = oneOf("ok", "error");
const ERROR_CODE = oneOf(...PRINT_ERROR_CODES);

/** Copies of each label, in buckets. */
export const COPIES_BUCKETS = ["1", "2-5", "6-20", "21+"] as const;
/** Distinct labels in one print (a spreadsheet run has many), in buckets. */
export const RECORDS_BUCKETS = ["1", "2-10", "11-100", "101+"] as const;

export const BROWSERS = [
  "chrome",
  "edge",
  "firefox",
  "safari",
  "opera",
  "samsung",
  "other",
] as const;
export const OSES = ["windows", "macos", "linux", "chromeos", "android", "ios", "other"] as const;

/** Sent with every event. */
export const COMMON = {
  /**
   * The build id (vite.config.ts BUILD_ID): the commit's short hash, or
   * "local", then the build time in base 36.
   */
  app_version: { kind: "id", pattern: /^(?:[0-9a-f]{7}|local)-[0-9a-z]{6,10}$/ },
  browser: oneOf(...BROWSERS),
  os: oneOf(...OSES),
} as const satisfies Record<string, FieldSpec>;

export const EVENTS = {
  /** A USB printer or serial port was picked in the browser's chooser. */
  printer_connected: {
    transport: oneOf("usb", "serial"),
    vendor_id: USB_ID,
    product_id: USB_ID,
    language: LANGUAGE,
    language_source: LANGUAGE_SOURCE,
  },
  /** The Printer tab's Test print. */
  test_print: {
    transport: oneOf("usb", "serial", "textqueue"),
    vendor_id: USB_ID,
    product_id: USB_ID,
    language: LANGUAGE,
    language_source: LANGUAGE_SOURCE,
    dpi: DPI,
    width_mm: SIDE_MM,
    height_mm: SIDE_MM,
    stock: STOCK,
    result: RESULT,
    error_code: ERROR_CODE,
  },
  /** A print from the Print button, whichever way it went. */
  print_result: {
    transport: oneOf("usb", "serial", "dialog", "textqueue"),
    vendor_id: USB_ID,
    product_id: USB_ID,
    language: LANGUAGE,
    language_source: LANGUAGE_SOURCE,
    dpi: DPI,
    width_mm: SIDE_MM,
    height_mm: SIDE_MM,
    stock: STOCK,
    copies: oneOf(...COPIES_BUCKETS),
    records: oneOf(...RECORDS_BUCKETS),
    result: RESULT,
    error_code: ERROR_CODE,
  },
} as const satisfies Record<string, Record<string, FieldSpec>>;

export type EventName = keyof typeof EVENTS;
export const EVENT_NAMES = Object.keys(EVENTS) as EventName[];

type ValueOf<F> = F extends { kind: "enum"; values: readonly (infer V)[] }
  ? V
  : F extends { kind: "int" }
    ? number
    : string;

/** The properties an event may carry, all optional. */
export type EventProps<E extends EventName> = {
  -readonly [K in keyof (typeof EVENTS)[E]]?: ValueOf<(typeof EVENTS)[E][K]>;
};

export type CommonProps = { -readonly [K in keyof typeof COMMON]: ValueOf<(typeof COMMON)[K]> };

/** A random id for one page load, tying its events together: 16 hex digits. */
export const SESSION_PATTERN = /^[0-9a-f]{16}$/;

/** What the browser POSTs to /ingest: one event. */
export interface IngestBody {
  event: EventName;
  session: string;
  properties: Record<string, string | number>;
}

/** The most bytes an /ingest body may have. A real one is about 400. */
export const MAX_BODY_BYTES = 2048;

export function isEventName(value: unknown): value is EventName {
  return typeof value === "string" && Object.hasOwn(EVENTS, value);
}

function fits(spec: FieldSpec, value: unknown): boolean {
  switch (spec.kind) {
    case "enum":
      return typeof value === "string" && spec.values.includes(value);
    case "int":
      return (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= spec.min &&
        value <= spec.max
      );
    case "id":
      return typeof value === "string" && spec.pattern.test(value);
  }
}

/**
 * The properties, if every one is allowed for this event (or is a common
 * property) and holds an allowed value; null otherwise. One bad property
 * drops the whole event rather than sending the rest: a property that isn't
 * on the list is a bug to find, not something to quietly trim.
 */
export function checkProperties(
  event: EventName,
  properties: unknown,
): Record<string, string | number> | null {
  if (typeof properties !== "object" || properties === null || Array.isArray(properties)) {
    return null;
  }
  const allowed: Record<string, FieldSpec> = { ...COMMON, ...EVENTS[event] };
  const checked: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (value === undefined) continue;
    const spec = Object.hasOwn(allowed, key) ? allowed[key] : undefined;
    if (!spec || !fits(spec, value)) return null;
    checked[key] = value as string | number;
  }
  return checked;
}

/** An /ingest body, if it is exactly one allowed event; null otherwise. */
export function checkIngestBody(body: unknown): IngestBody | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const { event, session, properties, ...rest } = body as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return null;
  if (!isEventName(event)) return null;
  if (typeof session !== "string" || !SESSION_PATTERN.test(session)) return null;
  const checked = checkProperties(event, properties);
  return checked && { event, session, properties: checked };
}

/** A field as plain JSON: patterns become their source text. */
type JsonFieldSpec =
  | { kind: "enum"; values: readonly string[] }
  | { kind: "int"; min: number; max: number }
  | { kind: "id"; pattern: string };

function toJson(fields: Record<string, FieldSpec>): Record<string, JsonFieldSpec> {
  return Object.fromEntries(
    Object.entries(fields).map(([key, spec]) => [
      key,
      spec.kind === "id" ? { kind: "id", pattern: spec.pattern.source } : spec,
    ]),
  );
}

/**
 * The whole allowlist as plain JSON. The Docker image's nginx checks events
 * with a copy of this (deploy/ingest.js, which has no TypeScript); a test
 * keeps that copy equal to this.
 */
export function allowlistJson() {
  return {
    maxBodyBytes: MAX_BODY_BYTES,
    session: SESSION_PATTERN.source,
    common: toJson(COMMON),
    events: Object.fromEntries(
      EVENT_NAMES.map((event) => [event, toJson(EVENTS[event] as Record<string, FieldSpec>)]),
    ),
  };
}
