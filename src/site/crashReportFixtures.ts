/**
 * Crash report bodies for the tests: one the allowlist accepts, and many
 * that it must drop, shared by the browser's, the Worker's and nginx's tests
 * (telemetryEvents.test.ts, src/worker/index.test.ts, src/deployIngest.test.ts).
 * Not part of the app.
 */

const FRAME = {
  platform: "web:javascript",
  filename: "/assets/app-B2x_9kQe.js",
  function: "render",
  lineno: 1,
  colno: 48213,
  in_app: true,
  chunk_id: "0197e6db-9a73-7b91-9e80-4e1b7158db5c",
};

const ITEM = {
  type: "TypeError",
  value: "message not sent",
  mechanism: { type: "onerror", handled: false, synthetic: false },
  stacktrace: {
    type: "raw",
    frames: [
      {
        platform: "web:javascript",
        filename: "/assets/app-B2x_9kQe.js",
        function: "?",
        lineno: 1,
        colno: 9120,
        in_app: true,
      },
      FRAME,
    ],
  },
};

/** A crash report as the browser sends it. */
export const REPORT_BODY = {
  event: "$exception",
  session: "0123456789abcdef",
  properties: {
    $exception_list: [ITEM],
    during_print: true,
    transport: "usb",
    language: "zpl",
    app_version: "abc1234-m4x2k3la",
    browser: "chrome",
    os: "linux",
  },
};

type Json = Record<string, unknown>;

function withProperties(change: Json): Json {
  return { ...REPORT_BODY, properties: { ...REPORT_BODY.properties, ...change } };
}

function withItem(change: Json): Json {
  return withProperties({ $exception_list: [{ ...ITEM, ...change }] });
}

function withFrame(change: Json): Json {
  return withItem({ stacktrace: { type: "raw", frames: [{ ...FRAME, ...change }] } });
}

/** A fake barcode value, the kind of thing an error message can quote. */
const BARCODE = "0123456789012";

/** Reports the allowlist must drop, each with what is wrong with it. */
export const BAD_REPORTS: [string, unknown][] = [
  ["the message", withItem({ value: `Bad barcode value ${BARCODE}` })],
  ["an empty message", withItem({ value: "" })],
  ["no value", withItem({ value: undefined })],
  ["a free-text type", withItem({ type: "Ada Lovelace" })],
  ["a type that names something, not an error", withItem({ type: "AdaLovelace" })],
  ["a type quoting a barcode", withItem({ type: `E${BARCODE}Error ` })],
  ["an absolute URL", withFrame({ filename: "https://nobslabels.com/assets/app-B2x_9kQe.js" })],
  ["the page URL", withFrame({ filename: "/app" })],
  ["a #label= link", withFrame({ filename: "/assets/app.js#label=eyJ2ZXJzaW9uIjoxfQ" })],
  ["a query", withFrame({ filename: "/assets/app.js?label=Ada" })],
  ["an extension's frame", withFrame({ filename: "chrome-extension://abcdef/content.js" })],
  ["another site's frame", withFrame({ filename: "https://cdn.example.com/lib.js" })],
  ["a file outside the bundle", withFrame({ filename: "/labels/ada.js" })],
  ["a path out of the bundle", withFrame({ filename: "/assets/../app.html" })],
  ["the URL as the function", withFrame({ function: "https://nobslabels.com/app" })],
  ["free text as the function", withFrame({ function: "print Ada's label" })],
  ["a fractional line", withFrame({ lineno: 1.5 })],
  ["a negative column", withFrame({ colno: -1 })],
  ["a line as text", withFrame({ lineno: "1" })],
  ["a bad chunk id", withFrame({ chunk_id: "not-a-chunk" })],
  ["another platform", withFrame({ platform: "node:javascript" })],
  ["a frame not in the app", withFrame({ in_app: false })],
  ["source lines on a frame", withFrame({ context_line: `print("${BARCODE}")` })],
  ["variables on a frame", withFrame({ vars: { value: BARCODE } })],
  ["the absolute path on a frame", withFrame({ abs_path: "https://nobslabels.com/app#label=x" })],
  ["a frame missing its line", withFrame({ lineno: undefined })],
  ["a frame missing its function (PostHog rejects it)", withFrame({ function: undefined })],
  ["a function name with text in it", withFrame({ function: "print label" })],
  ["no frames", withItem({ stacktrace: { type: "raw", frames: [] } })],
  [
    "too many frames",
    withItem({ stacktrace: { type: "raw", frames: Array.from({ length: 31 }, () => FRAME) } }),
  ],
  ["a resolved stack", withItem({ stacktrace: { type: "resolved", frames: [FRAME] } })],
  ["an extra key on the stack", withItem({ stacktrace: { ...ITEM.stacktrace, url: "/app" } })],
  ["an extra key on the exception", withItem({ module: "app" })],
  [
    "an extra key on the mechanism",
    withItem({ mechanism: { ...ITEM.mechanism, source: BARCODE } }),
  ],
  ["an unknown mechanism", withItem({ mechanism: { ...ITEM.mechanism, type: "console" } })],
  ["a synthetic error", withItem({ mechanism: { ...ITEM.mechanism, synthetic: true } })],
  ["handled as text", withItem({ mechanism: { ...ITEM.mechanism, handled: "no" } })],
  ["two exceptions", withProperties({ $exception_list: [ITEM, ITEM] })],
  ["no exception", withProperties({ $exception_list: [] })],
  ["the list as an object", withProperties({ $exception_list: ITEM })],
  ["no list", withProperties({ $exception_list: undefined })],
  ["the page URL", withProperties({ $current_url: "https://nobslabels.com/app#label=x" })],
  ["the referrer", withProperties({ $referrer: "https://example.com/" })],
  ["the message beside the list", withProperties({ message: BARCODE })],
  ["a label", withProperties({ label_text: "Ada Lovelace" })],
  ["a printer event's field", withProperties({ copies: "1" })],
  ["during_print as text", withProperties({ during_print: "true" })],
  ["an unknown transport", withProperties({ transport: "bluetooth" })],
  ["an extra key on the body", { ...REPORT_BODY, message: BARCODE }],
];
