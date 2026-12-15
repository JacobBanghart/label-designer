/**
 * Anonymous crash reports: when the editor hits an error, the error's type
 * and where in the site's own code it happened, so bugs (and prints that
 * crashed) can be found and fixed. Sent as PostHog error tracking's
 * `$exception` event, through the same /ingest, switch and Global Privacy
 * Control check as the printer stats (telemetry.ts), and only by a build
 * that sends those (SITE_TELEMETRY).
 *
 * What a report holds is cut down here, before anything is sent, and the
 * allowlist (telemetryEvents.ts EXCEPTION) is checked again by the browser
 * and the server:
 *
 * - the type: the error's name, kept only if it is an identifier ending in
 *   Error or Exception (TypeError, NotAllowedError, DOMException), else
 *   "Error";
 * - never the message, which can quote anything (a barcode value, a file
 *   name): a fixed text instead, or for the print path's own reports the
 *   error code the print got. It is cut out of the stack text too;
 * - frames from the site's own bundle only (/assets/*.js on this origin),
 *   as a path, function name, line and column. Frames from extensions,
 *   other sites, eval'd code and the page's URL are dropped, so no
 *   `#label=` link can leak.
 *
 * Each page load sends at most MAX_REPORTS, and the same error once.
 */

import type { PrintErrorCode } from "../core/printErrors.ts";
import { trackException } from "./telemetry.ts";
import {
  EXCEPTION,
  MESSAGE_NOT_SENT,
  type ExceptionFrame,
  type ExceptionItem,
  type ExceptionProps,
  UNKNOWN_FUNCTION,
} from "./telemetryEvents.ts";

/** The most reports one page load sends. */
export const MAX_REPORTS = 5;

/** The route and printer language of a print in progress. */
export type PrintContext = Pick<ExceptionProps, "transport" | "language">;

type Mechanism = ExceptionItem["mechanism"]["type"];

/** What a report is made from, besides the error. */
export interface ReportOptions {
  mechanism: Mechanism;
  /** The print in progress, if any. */
  print: PrintContext | null;
  /** For the print path's own reports: the code its print_result got. */
  code?: PrintErrorCode;
}

/** Where the page is, and the chunk ids posthog-cli injected into the bundle. */
export interface PageEnv {
  /** The page's origin, e.g. https://nobslabels.com. */
  origin: string;
  /** globalThis._posthogChunkIds: a stack taken in each chunk, to its chunk id. */
  chunkIds: unknown;
}

/** A stack line's parts, before anything is checked. */
interface StackLine {
  fn: string;
  url: string;
  line: number;
  col: number;
}

// V8: "    at fn (url:1:2)" or "    at url:1:2".
const V8_LINE = /^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?\s*$/;
// SpiderMonkey and JavaScriptCore: "fn@url:1:2" or "@url:1:2".
const GECKO_LINE = /^\s*(?:(.*?)@)?(.+?):(\d+):(\d+)\s*$/;

function stackLines(stack: string): StackLine[] {
  const lines: StackLine[] = [];
  for (const text of stack.split("\n")) {
    const match = /^\s*at /.test(text) ? V8_LINE.exec(text) : GECKO_LINE.exec(text);
    if (!match) continue;
    lines.push({
      fn: match[1] ?? "",
      url: match[2]!,
      line: Number(match[3]),
      col: Number(match[4]),
    });
  }
  // Stacks list the innermost call first; PostHog wants it last.
  return lines.reverse();
}

/** A frame's file as a path, if it is one of the site's own bundle files; else null. */
export function ownFile(url: string, origin: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.origin !== origin || parsed.username !== "" || parsed.password !== "") return null;
  return EXCEPTION.filename.test(parsed.pathname) ? parsed.pathname : null;
}

/**
 * A function's name as an identifier, or "" when it isn't one. Engines write
 * "Object.render", "new Foo", "async load" or "outer/<"; the last plain name
 * is kept.
 */
export function functionName(raw: string): string {
  const name = raw
    .replace(/^(?:async\*?|new)\s*/, "")
    .split(/[./<\s]/)
    .filter((part) => part !== "")
    .at(-1);
  return name !== undefined && EXCEPTION.function.test(name) ? name : "";
}

/** The error's type: its name if it is an identifier ending in Error or Exception, else "Error". */
export function errorType(error: unknown): string {
  if (typeof error !== "object" || error === null) return "Error";
  const named = (value: unknown) => typeof value === "string" && EXCEPTION.type.test(value);
  const name = (error as { name?: unknown }).name;
  if (named(name)) return name as string;
  const constructor: unknown = Object.getPrototypeOf(error)?.constructor?.name;
  return named(constructor) ? (constructor as string) : "Error";
}

/** The error's stack text, with its message cut out wherever it appears. */
function stackText(error: unknown): string {
  if (typeof error !== "object" || error === null) return "";
  const { stack, message } = error as { stack?: unknown; message?: unknown };
  if (typeof stack !== "string") return "";
  return typeof message === "string" && message !== "" ? stack.split(message).join("") : stack;
}

/** Each own bundle file's chunk id, from the stacks posthog-cli's snippet took. */
export function chunkIdsByFile(chunkIds: unknown, origin: string): Map<string, string> {
  const byFile = new Map<string, string>();
  if (typeof chunkIds !== "object" || chunkIds === null) return byFile;
  for (const [stack, id] of Object.entries(chunkIds)) {
    if (typeof id !== "string" || !EXCEPTION.chunk_id.pattern.test(id)) continue;
    // The innermost own frame is the chunk the snippet ran in.
    const file = stackLines(stack)
      .map((line) => ownFile(line.url, origin))
      .findLast((path) => path !== null);
    if (file) byFile.set(file, id);
  }
  return byFile;
}

/** The error's frames in the site's own bundle, innermost last, at most maxFrames. */
export function ownFrames(error: unknown, env: PageEnv): ExceptionFrame[] {
  const chunks = chunkIdsByFile(env.chunkIds, env.origin);
  const frames: ExceptionFrame[] = [];
  for (const line of stackLines(stackText(error))) {
    const filename = ownFile(line.url, env.origin);
    if (filename === null) continue;
    if (line.line < EXCEPTION.lineno.min || line.line > EXCEPTION.lineno.max) continue;
    if (line.col < EXCEPTION.colno.min || line.col > EXCEPTION.colno.max) continue;
    const fn = functionName(line.fn);
    const chunk = chunks.get(filename);
    frames.push({
      platform: "web:javascript",
      filename,
      function: fn === "" ? UNKNOWN_FUNCTION : fn,
      lineno: line.line,
      colno: line.col,
      in_app: true,
      ...(chunk === undefined ? {} : { chunk_id: chunk }),
    });
  }
  return frames.slice(-EXCEPTION.maxFrames);
}

/**
 * A crash report's properties for `error`, or null when it has no frame in
 * the site's own code: an extension's error, another site's script, or a
 * value thrown without a stack. Those are not ours to fix, and say nothing.
 */
export function exceptionReport(
  error: unknown,
  options: ReportOptions,
  env: PageEnv,
): ExceptionProps | null {
  const frames = ownFrames(error, env);
  if (frames.length === 0) return null;
  const item: ExceptionItem = {
    type: errorType(error),
    value: options.code ?? MESSAGE_NOT_SENT,
    mechanism: {
      type: options.mechanism,
      handled: options.mechanism === "print",
      synthetic: false,
    },
    stacktrace: { type: "raw", frames },
  };
  return {
    $exception_list: [item],
    during_print: options.print !== null,
    ...options.print,
  };
}

/** The same error, for counting it once: its type and where it happened. */
export function fingerprint(report: ExceptionProps): string {
  const [item] = report.$exception_list;
  return [
    item.type,
    ...item.stacktrace.frames.map((f) => `${f.filename}:${f.lineno}:${f.colno}`),
  ].join("|");
}

/** Sends reports, at most `limit` per page load and each error once. */
export function reporter(send: (report: ExceptionProps) => void, limit = MAX_REPORTS) {
  const seen = new Set<string>();
  return (report: ExceptionProps | null): boolean => {
    if (report === null || seen.size >= limit) return false;
    const key = fingerprint(report);
    if (seen.has(key)) return false;
    seen.add(key);
    send(report);
    return true;
  };
}

const prints = new Set<PrintContext>();

/** The print in progress, if any: the latest one started. */
function currentPrint(): PrintContext | null {
  return [...prints].at(-1) ?? null;
}

/**
 * Marks a print as in progress, so an error while it runs is reported with
 * `during_print`. Returns the call that marks it done.
 */
export function printStarted(context: PrintContext): () => void {
  if (!__TELEMETRY__) return () => {};
  const own = { ...context };
  prints.add(own);
  return () => void prints.delete(own);
}

let report: ((report: ExceptionProps | null) => boolean) | null = null;

function pageEnv(): PageEnv {
  return {
    origin: location.origin,
    chunkIds: (globalThis as { _posthogChunkIds?: unknown })._posthogChunkIds,
  };
}

function capture(error: unknown, options: ReportOptions): void {
  try {
    report ??= reporter(trackException);
    report(exceptionReport(error, options, pageEnv()));
  } catch {
    // A crash report is never worth another error.
  }
}

/** Reports an error the print path caught, with the code its print_result got. */
export function reportPrintError(
  error: unknown,
  print: PrintContext,
  code: "render_failed" | "crashed",
): void {
  if (!__TELEMETRY__) return;
  capture(error, { mechanism: "print", print, code });
}

/**
 * Reports the editor's uncaught errors and unhandled promise rejections from
 * now on. A build without stats compiles this to nothing.
 */
export function installCrashReports(target: Pick<Window, "addEventListener"> = window): void {
  if (!__TELEMETRY__) return;
  target.addEventListener("error", (event: ErrorEvent) => {
    // A cross-origin script's error has no error object: nothing of ours.
    if (event.error != null) capture(event.error, { mechanism: "onerror", print: currentPrint() });
  });
  target.addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => {
    capture(event.reason, { mechanism: "onunhandledrejection", print: currentPrint() });
  });
}
