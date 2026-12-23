/**
 * The anonymous usage stats, printer stats and crash reports: every event the app may
 * send, and for each the only properties it may carry, with the values each
 * may take.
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
  | { readonly kind: "id"; readonly pattern: RegExp }
  | { readonly kind: "bool" };

const oneOf = <const V extends readonly string[]>(...values: V) =>
  ({ kind: "enum", values }) as const;
const int = (min: number, max: number) => ({ kind: "int", min, max }) as const;

/** A USB vendor or product id: 16 bits. */
const USB_ID = int(0, 0xffff);
const LANGUAGE = oneOf("tspl", "zpl", "escpos");
/** Every print route: USB, serial port, the browser's print dialog, the Windows text queue. */
const PRINT_TRANSPORT = oneOf("usb", "serial", "dialog", "textqueue");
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

/** The languages the site comes in (src/i18n/locales.ts LOCALES; a test keeps them in step). */
export const UI_LANGUAGES = ["en", "de", "fr", "es", "it", "nl", "pt-BR", "ja", "zh-Hans"] as const;

/** The controls whose use is counted, by a fixed name: never the text on them. */
export const ACTIONS = [
  // Landing page.
  "open_editor",
  "open_file",
  "view_source",
  // Editor.
  "template_picked",
  "element_added",
  "import",
  "export",
  "print_clicked",
  "printer_picker_opened",
  "printer_picker_cancelled",
  "usb_help_opened",
  "sync_google",
  "sync_dropbox",
  "save_folder",
  // Either page.
  "feedback_opened",
] as const;

/** What an action was about: the kind of element, or of file. Never its content or name. */
export const ACTION_KINDS = [
  "text",
  "image",
  "barcode",
  "shape",
  "label",
  "pdf",
  "png",
  "zpl",
  "json",
  "data",
  "other",
] as const;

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
  /** The landing page or the editor was opened. */
  page_view: {
    page: oneOf("landing", "editor"),
    /** Whether the visit came from a page of this site. The address itself is never sent. */
    came_from: oneOf("this_site", "elsewhere"),
    /** Whether this browser already holds a saved label: a yes or no, not an id. */
    returning: { kind: "bool" },
    ui_language: oneOf(...UI_LANGUAGES),
  },
  /** One of the ACTIONS was used. */
  action: {
    name: oneOf(...ACTIONS),
    kind: oneOf(...ACTION_KINDS),
  },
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
    transport: PRINT_TRANSPORT,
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
    : F extends { kind: "bool" }
      ? boolean
      : string;

/** The properties an event may carry, all optional. */
export type EventProps<E extends EventName> = {
  -readonly [K in keyof (typeof EVENTS)[E]]?: ValueOf<(typeof EVENTS)[E][K]>;
};

export type CommonProps = { -readonly [K in keyof typeof COMMON]: ValueOf<(typeof COMMON)[K]> };

/** A random id for one visit in one tab, tying its events together: 16 hex digits. */
export const SESSION_PATTERN = /^[0-9a-f]{16}$/;

/**
 * A crash report: PostHog error tracking's own event, `$exception`, in the
 * shape its error tracking reads (a list of one exception, with a type, a
 * mechanism and a stack of frames). Unlike the printer events it is nested,
 * so it has its own check, checkException(), but the same rule: every key
 * and value is on this list, or the whole report is dropped.
 *
 * It never carries the error's message (which can quote anything, a barcode
 * value included), a URL, or a frame from anything but the site's own
 * bundle. docs/telemetry.md describes every field.
 */
export const EXCEPTION_EVENT = "$exception";

/**
 * PostHog's name for a frame whose function has no plain name (its SDK sends
 * the same). PostHog rejects a frame with no `function` at all.
 */
export const UNKNOWN_FUNCTION = "?";

/** A JavaScript identifier, as a function name, or UNKNOWN_FUNCTION: never free text. */
const IDENTIFIER = /^(?:\?|[A-Za-z_$][\w$]{0,63})$/;

/**
 * The fixed text sent in place of every error's message. Only the print
 * path's own errors say more: they send the error code the print got.
 */
export const MESSAGE_NOT_SENT = "message not sent";

export const EXCEPTION = {
  /**
   * The error's type: its name, such as TypeError or NotAllowedError, or its
   * class's. An identifier ending in Error or Exception.
   */
  type: /^(?:[A-Za-z_$][\w$]{0,55})?(?:Error|Exception)$/,
  value: oneOf(MESSAGE_NOT_SENT, ...PRINT_ERROR_CODES),
  /**
   * How it was caught: an uncaught error, an unhandled promise rejection, or
   * an error the print path caught (`handled` is true only for that).
   */
  mechanism: oneOf("onerror", "onunhandledrejection", "print"),
  /** The most frames one report carries; the outermost are dropped. */
  maxFrames: 30,
  /**
   * A file of the site's own bundle, by path alone (no origin, query or
   * hash): Vite names them /assets/<name>-<hash>.js.
   */
  filename: /^\/assets\/[\w-][\w.-]{0,63}\.js$/,
  function: IDENTIFIER,
  lineno: int(1, 100_000_000),
  colno: int(0, 100_000_000),
  /**
   * The id posthog-cli's `sourcemap inject` gives a bundle file, which ties
   * a frame to its uploaded source map: a UUID.
   */
  chunk_id: {
    kind: "id",
    pattern: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
  },
  /** Beside the list, with the common properties. */
  properties: {
    /** Whether a print was in progress. */
    during_print: { kind: "bool" },
    /** The print's route and printer language, when a print was in progress. */
    transport: PRINT_TRANSPORT,
    language: LANGUAGE,
  },
} as const;

/** One frame of a crash report's stack, innermost last. */
export interface ExceptionFrame {
  platform: "web:javascript";
  filename: string;
  function: string;
  lineno: number;
  colno: number;
  in_app: true;
  chunk_id?: string;
}

/** The one exception a crash report carries. */
export interface ExceptionItem {
  type: string;
  value: (typeof EXCEPTION.value.values)[number];
  mechanism: {
    type: (typeof EXCEPTION.mechanism.values)[number];
    handled: boolean;
    synthetic: false;
  };
  stacktrace: { type: "raw"; frames: ExceptionFrame[] };
}

/** A crash report's own properties; the common ones are added when it is sent. */
export type ExceptionProps = {
  $exception_list: [ExceptionItem];
} & {
  -readonly [K in keyof typeof EXCEPTION.properties]?: ValueOf<(typeof EXCEPTION.properties)[K]>;
};

type Json = string | number | boolean | Json[] | { [key: string]: Json };

/** A plain object holding exactly `required` and some of `optional`, and nothing else. */
function hasKeys(value: unknown, required: string[], optional: string[] = []): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return (
    required.every((key) => Object.hasOwn(value, key)) &&
    keys.every((key) => required.includes(key) || optional.includes(key))
  );
}

function checkFrame(frame: unknown): boolean {
  if (
    !hasKeys(frame, ["platform", "filename", "function", "lineno", "colno", "in_app"], ["chunk_id"])
  ) {
    return false;
  }
  const f = frame as Record<string, unknown>;
  return (
    f.platform === "web:javascript" &&
    f.in_app === true &&
    fits({ kind: "id", pattern: EXCEPTION.filename }, f.filename) &&
    fits(EXCEPTION.lineno, f.lineno) &&
    fits(EXCEPTION.colno, f.colno) &&
    fits({ kind: "id", pattern: EXCEPTION.function }, f.function) &&
    (f.chunk_id === undefined || fits(EXCEPTION.chunk_id, f.chunk_id))
  );
}

function checkExceptionItem(item: unknown): boolean {
  if (!hasKeys(item, ["type", "value", "mechanism", "stacktrace"])) return false;
  const { type, value, mechanism, stacktrace } = item as Record<string, unknown>;
  if (!fits({ kind: "id", pattern: EXCEPTION.type }, type)) return false;
  if (!fits(EXCEPTION.value, value)) return false;
  if (!hasKeys(mechanism, ["type", "handled", "synthetic"])) return false;
  const m = mechanism as Record<string, unknown>;
  if (!fits(EXCEPTION.mechanism, m.type) || typeof m.handled !== "boolean") return false;
  if (m.synthetic !== false) return false;
  if (!hasKeys(stacktrace, ["type", "frames"])) return false;
  const { type: kind, frames } = stacktrace as Record<string, unknown>;
  return (
    kind === "raw" &&
    Array.isArray(frames) &&
    frames.length >= 1 &&
    frames.length <= EXCEPTION.maxFrames &&
    frames.every(checkFrame)
  );
}

/**
 * A crash report's properties, if they are exactly the allowed shape: one
 * exception of an identifier type, a fixed value, a known mechanism and
 * 1 to maxFrames frames of the site's own bundle, plus the allowed
 * properties beside it. Null otherwise, as for checkProperties.
 */
export function checkException(properties: unknown): Record<string, Json> | null {
  if (typeof properties !== "object" || properties === null || Array.isArray(properties)) {
    return null;
  }
  const allowed: Record<string, FieldSpec> = { ...COMMON, ...EXCEPTION.properties };
  const checked: Record<string, Json> = {};
  let list = false;
  for (const [key, value] of Object.entries(properties)) {
    if (value === undefined) continue;
    if (key === "$exception_list") {
      if (!Array.isArray(value) || value.length !== 1 || !checkExceptionItem(value[0])) return null;
      list = true;
    } else {
      const spec = Object.hasOwn(allowed, key) ? allowed[key] : undefined;
      if (!spec || !fits(spec, value)) return null;
    }
    checked[key] = value as Json;
  }
  return list ? checked : null;
}

/** What the browser POSTs to /ingest: one event. */
export interface IngestBody {
  event: EventName | typeof EXCEPTION_EVENT;
  session: string;
  properties: Record<string, Json>;
}

/**
 * The most bytes an /ingest body may have. A printer event is about 400; a
 * crash report with Chrome's usual ten frames about 2,000. The browser drops
 * a report's outermost frames until it fits.
 */
export const MAX_BODY_BYTES = 8192;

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
    case "bool":
      return typeof value === "boolean";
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
): Record<string, string | number | boolean> | null {
  if (typeof properties !== "object" || properties === null || Array.isArray(properties)) {
    return null;
  }
  const allowed: Record<string, FieldSpec> = { ...COMMON, ...EVENTS[event] };
  const checked: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (value === undefined) continue;
    const spec = Object.hasOwn(allowed, key) ? allowed[key] : undefined;
    if (!spec || !fits(spec, value)) return null;
    checked[key] = value as string | number | boolean;
  }
  return checked;
}

/** An /ingest body, if it is exactly one allowed event; null otherwise. */
export function checkIngestBody(body: unknown): IngestBody | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const { event, session, properties, ...rest } = body as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return null;
  if (typeof session !== "string" || !SESSION_PATTERN.test(session)) return null;
  if (event === EXCEPTION_EVENT) {
    const checked = checkException(properties);
    return checked && { event, session, properties: checked };
  }
  if (!isEventName(event)) return null;
  const checked = checkProperties(event, properties);
  return checked && { event, session, properties: checked };
}

/** A field as plain JSON: patterns become their source text. */
type JsonFieldSpec =
  | { kind: "enum"; values: readonly string[] }
  | { kind: "int"; min: number; max: number }
  | { kind: "id"; pattern: string }
  | { kind: "bool" };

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
    exception: {
      event: EXCEPTION_EVENT,
      type: EXCEPTION.type.source,
      value: EXCEPTION.value.values,
      mechanism: EXCEPTION.mechanism.values,
      maxFrames: EXCEPTION.maxFrames,
      filename: EXCEPTION.filename.source,
      function: EXCEPTION.function.source,
      lineno: EXCEPTION.lineno,
      colno: EXCEPTION.colno,
      chunk_id: EXCEPTION.chunk_id.pattern.source,
      properties: toJson(EXCEPTION.properties),
    },
  };
}
