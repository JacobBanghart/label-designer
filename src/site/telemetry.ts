/**
 * Anonymous usage and printer stats: which parts of the site get used, which
 * printers, languages and settings people print with, and whether it worked.
 * Never label content (see the allowlist,
 * telemetryEvents.ts, and docs/telemetry.md). Crash reports
 * (crashReports.ts) are sent the same way, under the same switch.
 *
 * Only the official site sends anything. Its build sets SITE_TELEMETRY=1
 * (vite.config.ts); every other build (staging, local, the Docker image) has
 * TELEMETRY_BUILD false, shows no notice or switch, and sends nothing.
 *
 * On by default, announced once, and off when the person turns it off (a flag
 * in localStorage) or their browser sends Global Privacy Control.
 *
 * Events go to the same origin's /ingest, which the site's Worker
 * (src/worker/index.ts) checks again and forwards without the visitor's IP.
 * No cookies and nothing kept to recognise anyone later: the only id is a
 * random one in sessionStorage, which the browser drops with the tab. It ties
 * a visit together (landing page, editor, connect, print), so it shows where
 * people stop.
 *
 * Sending never gets in the way of printing: it is fire-and-forget, and any
 * error is swallowed.
 */

import {
  BROWSERS,
  checkException,
  checkProperties,
  EXCEPTION_EVENT,
  MAX_BODY_BYTES,
  OSES,
  type CommonProps,
  type EventName,
  type EventProps,
  SESSION_PATTERN,
  type ExceptionProps,
  type IngestBody,
} from "./telemetryEvents.ts";

/** Whether this build may send stats at all: the official site's build only. */
export const TELEMETRY_BUILD: boolean = __TELEMETRY__;

export const INGEST_URL = "/ingest";

/** "0" when the person turned the stats off; anything else means on. */
export const TELEMETRY_KEY = "label-designer:telemetry";
/**
 * Set once the notice has been closed or acted on. Renamed when the stats grow
 * (last: usage stats, December 2026), so everyone is told once more.
 */
export const TELEMETRY_NOTICE_KEY = "label-designer:telemetry-notice-seen-2";

type BrowserFamily = (typeof BROWSERS)[number];
type OsFamily = (typeof OSES)[number];

/** The browser's family from its user agent string. The string itself is never sent. */
export function browserFamily(ua: string): BrowserFamily {
  if (/\bEdg(e|A|iOS)?\//.test(ua)) return "edge";
  if (/\bOPR\/|\bOpera\b/.test(ua)) return "opera";
  if (/\bSamsungBrowser\//.test(ua)) return "samsung";
  if (/\b(Firefox|FxiOS)\//.test(ua)) return "firefox";
  if (/\b(Chrome|Chromium|CriOS)\//.test(ua)) return "chrome";
  if (/\bSafari\//.test(ua) && /\bVersion\//.test(ua)) return "safari";
  return "other";
}

/** The operating system's family from the user agent string. */
export function osFamily(ua: string): OsFamily {
  if (/\b(iPhone|iPad|iPod)\b/.test(ua)) return "ios";
  if (/\bAndroid\b/.test(ua)) return "android";
  if (/\bCrOS\b/.test(ua)) return "chromeos";
  if (/\bWindows\b/.test(ua)) return "windows";
  if (/\bMac OS X\b|\bMacintosh\b/.test(ua)) return "macos";
  if (/\bLinux\b/.test(ua)) return "linux";
  return "other";
}

/** Whether the browser asks sites not to share or sell the person's data. */
export function privacySignal(nav: { globalPrivacyControl?: unknown } | undefined): boolean {
  return nav?.globalPrivacyControl === true;
}

/** Whether the person has left the stats on (the default). */
export function readTelemetryChoice(
  storage: Pick<Storage, "getItem"> | null = globalThis.localStorage ?? null,
): boolean {
  try {
    return storage?.getItem(TELEMETRY_KEY) !== "0";
  } catch {
    return true;
  }
}

export function storeTelemetryChoice(
  on: boolean,
  storage: Pick<Storage, "setItem"> | null = globalThis.localStorage ?? null,
): void {
  try {
    storage?.setItem(TELEMETRY_KEY, on ? "1" : "0");
  } catch {
    // Storage blocked: the choice lasts for this page only. Nothing is
    // stored, so tracking falls back to the default next time, which the
    // notice says.
  }
}

/** The visit's id, in sessionStorage: gone when the tab closes. */
export const SESSION_KEY = "label-designer:visit";

let session = "";

function tabStorage(): Pick<Storage, "getItem" | "setItem"> | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * This visit's random id: 16 hex digits, shared by the pages opened one after
 * another in this tab. With storage blocked it lasts for the page load.
 */
export function sessionId(storage = tabStorage()): string {
  if (session !== "") return session;
  try {
    const kept = storage?.getItem(SESSION_KEY) ?? "";
    if (SESSION_PATTERN.test(kept)) return (session = kept);
  } catch {
    // Storage blocked: a new id below.
  }
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  session = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  try {
    storage?.setItem(SESSION_KEY, session);
  } catch {
    // As above.
  }
  return session;
}

/** An event's body for /ingest, or null if it is not allowed (see checkProperties). */
export function ingestBody<E extends EventName>(
  event: E,
  props: EventProps<E>,
  common: CommonProps,
  session: string,
): IngestBody | null {
  const properties = checkProperties(event, { ...props, ...common });
  return properties && { event, session, properties };
}

export interface SendDeps {
  build: boolean;
  /** The person's choice, read when the event happens. */
  enabled: () => boolean;
  privacySignal: boolean;
  /** A script is driving the browser (navigator.webdriver): a bot or a test, not a visitor. */
  automated: boolean;
  userAgent: string;
  appVersion: string;
  session: () => string;
  send: (url: string, body: string) => void;
}

function beacon(url: string, body: string): void {
  const blob = new Blob([body], { type: "application/json" });
  if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon(url, blob)) return;
  void fetch(url, {
    method: "POST",
    body: blob,
    keepalive: true,
    credentials: "omit",
    headers: { "Content-Type": "application/json" },
  }).catch(() => {});
}

function browserDeps(): SendDeps {
  const nav = typeof navigator === "undefined" ? undefined : navigator;
  return {
    build: TELEMETRY_BUILD,
    enabled: () => readTelemetryChoice(),
    privacySignal: privacySignal(nav as { globalPrivacyControl?: unknown } | undefined),
    automated: nav?.webdriver === true,
    userAgent: nav?.userAgent ?? "",
    appVersion: __BUILD_ID__,
    session: () => sessionId(),
    send: beacon,
  };
}

/**
 * Send one event, if this build sends stats and the person hasn't turned them
 * off. Never throws and never waits: call it and carry on.
 */
export function track<E extends EventName>(event: E, props: EventProps<E>): void {
  // A constant: every build but the official site's compiles this to nothing,
  // and the sending code below is left out of its bundle.
  if (!__TELEMETRY__) return;
  sendEvent(event, props, browserDeps());
}

/** The common properties, or null when nothing may be sent (build, switch, GPC). */
function commonProps(deps: SendDeps): CommonProps | null {
  if (!deps.build || deps.privacySignal || deps.automated || !deps.enabled()) return null;
  return {
    app_version: deps.appVersion,
    browser: browserFamily(deps.userAgent),
    os: osFamily(deps.userAgent),
  };
}

/** track(), with what it reads from the browser passed in. */
export function sendEvent<E extends EventName>(
  event: E,
  props: EventProps<E>,
  deps: SendDeps,
): void {
  try {
    const common = commonProps(deps);
    if (!common) return;
    const body = ingestBody(event, props, common, deps.session());
    if (body) deps.send(INGEST_URL, JSON.stringify(body));
  } catch {
    // Stats are never worth an error.
  }
}

/**
 * A crash report's /ingest body, as JSON, if it is allowed (checkException)
 * and fits in MAX_BODY_BYTES once its outermost frames are dropped; null
 * otherwise.
 */
export function exceptionBody(
  props: ExceptionProps,
  common: CommonProps,
  session: string,
): string | null {
  const [item] = props.$exception_list;
  let frames = item.stacktrace.frames;
  while (frames.length > 0) {
    const properties = checkException({
      ...props,
      ...common,
      $exception_list: [{ ...item, stacktrace: { ...item.stacktrace, frames } }],
    });
    if (!properties) return null;
    const body = JSON.stringify({ event: EXCEPTION_EVENT, session, properties });
    if (new TextEncoder().encode(body).length <= MAX_BODY_BYTES) return body;
    // Frames run outermost first: keep the innermost, where it went wrong.
    frames = frames.slice(1);
  }
  return null;
}

/**
 * Send one crash report (src/site/crashReports.ts builds it), on the same
 * terms as track(): this build sends stats, the person hasn't turned them
 * off, and the browser has no Global Privacy Control. Never throws.
 */
export function trackException(props: ExceptionProps): void {
  if (!__TELEMETRY__) return;
  sendException(props, browserDeps());
}

/** trackException(), with what it reads from the browser passed in. */
export function sendException(props: ExceptionProps, deps: SendDeps): void {
  try {
    const common = commonProps(deps);
    if (!common) return;
    const body = exceptionBody(props, common, deps.session());
    if (body) deps.send(INGEST_URL, body);
  } catch {
    // Crash reports are never worth another error.
  }
}
