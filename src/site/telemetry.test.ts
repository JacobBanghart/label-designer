import { describe, expect, it, vi } from "vite-plus/test";

import {
  browserFamily,
  INGEST_URL,
  osFamily,
  privacySignal,
  readTelemetryChoice,
  sendEvent,
  sendException,
  SESSION_KEY,
  sessionId,
  storeTelemetryChoice,
  TELEMETRY_BUILD,
  TELEMETRY_KEY,
  track,
  type SendDeps,
} from "./telemetry.ts";
import { REPORT_BODY } from "./crashReportFixtures.ts";
import { checkIngestBody, MAX_BODY_BYTES, type ExceptionProps } from "./telemetryEvents.ts";

const UA = {
  chromeLinux:
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  edgeWindows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  firefoxMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.7; rv:133.0) Gecko/20100101 Firefox/133.0",
  safariIphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  chromeIphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  samsungAndroid:
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  operaWindows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0",
  chromebook:
    "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

describe("browser and OS families", () => {
  it("reads the family, never more", () => {
    expect(browserFamily(UA.chromeLinux)).toBe("chrome");
    expect(browserFamily(UA.edgeWindows)).toBe("edge");
    expect(browserFamily(UA.firefoxMac)).toBe("firefox");
    expect(browserFamily(UA.safariIphone)).toBe("safari");
    expect(browserFamily(UA.chromeIphone)).toBe("chrome");
    expect(browserFamily(UA.samsungAndroid)).toBe("samsung");
    expect(browserFamily(UA.operaWindows)).toBe("opera");
    expect(browserFamily("")).toBe("other");

    expect(osFamily(UA.chromeLinux)).toBe("linux");
    expect(osFamily(UA.edgeWindows)).toBe("windows");
    expect(osFamily(UA.firefoxMac)).toBe("macos");
    expect(osFamily(UA.safariIphone)).toBe("ios");
    expect(osFamily(UA.samsungAndroid)).toBe("android");
    expect(osFamily(UA.chromebook)).toBe("chromeos");
    expect(osFamily("")).toBe("other");
  });
});

function deps(overrides: Partial<SendDeps> = {}): SendDeps & { sent: [string, string][] } {
  const sent: [string, string][] = [];
  return {
    build: true,
    enabled: () => true,
    privacySignal: false,
    automated: false,
    userAgent: UA.chromeLinux,
    appVersion: "abc1234-m4x2k3la",
    session: () => "0123456789abcdef",
    send: (url, body) => void sent.push([url, body]),
    sent,
    ...overrides,
  };
}

describe("sendEvent", () => {
  it("sends one allowed event to /ingest, with the coarse browser and OS", () => {
    const d = deps();
    sendEvent("print_result", { transport: "dialog", result: "ok", copies: "1" }, d);
    expect(d.sent).toHaveLength(1);
    const [url, body] = d.sent[0]!;
    expect(url).toBe(INGEST_URL);
    const parsed = JSON.parse(body) as unknown;
    expect(parsed).toEqual({
      event: "print_result",
      session: "0123456789abcdef",
      properties: {
        transport: "dialog",
        result: "ok",
        copies: "1",
        app_version: "abc1234-m4x2k3la",
        browser: "chrome",
        os: "linux",
      },
    });
    // What the Worker checks it against.
    expect(checkIngestBody(parsed)).toEqual(parsed);
    expect(body).not.toContain("Mozilla");
  });

  it("sends nothing from a build without stats, when turned off, under GPC, or from a test browser", () => {
    for (const d of [
      deps({ build: false }),
      deps({ enabled: () => false }),
      deps({ privacySignal: true }),
      deps({ automated: true }),
    ]) {
      sendEvent("test_print", { transport: "usb", result: "ok" }, d);
      expect(d.sent).toEqual([]);
    }
  });

  it("drops an event with a property off the list instead of sending it", () => {
    const d = deps();
    sendEvent("test_print", { transport: "usb", label: "Ada" } as never, d);
    sendEvent("test_print", { transport: "usb", width_mm: 9999 }, d);
    expect(d.sent).toEqual([]);
  });

  it("never throws, whatever fails", () => {
    const d = deps({
      send: () => {
        throw new Error("offline");
      },
    });
    expect(() => sendEvent("test_print", { transport: "usb" }, d)).not.toThrow();
    const e = deps({
      enabled: () => {
        throw new Error("storage");
      },
    });
    expect(() => sendEvent("test_print", { transport: "usb" }, e)).not.toThrow();
  });
});

describe("sendException", () => {
  const { app_version, browser, os, ...own } = REPORT_BODY.properties;
  const report = own as unknown as ExceptionProps;

  it("sends a crash report to /ingest as $exception, with the common properties", () => {
    const d = deps();
    sendException(report, d);
    expect(d.sent).toHaveLength(1);
    const [url, body] = d.sent[0]!;
    expect(url).toBe(INGEST_URL);
    expect(JSON.parse(body)).toEqual(REPORT_BODY);
    expect(checkIngestBody(JSON.parse(body))).toEqual(REPORT_BODY);
    expect([app_version, browser, os]).toEqual(["abc1234-m4x2k3la", "chrome", "linux"]);
  });

  it("sends nothing from a build without stats, when turned off, or under GPC: one switch", () => {
    for (const d of [
      deps({ build: false }),
      deps({ enabled: () => false }),
      deps({ privacySignal: true }),
    ]) {
      sendException(report, d);
      expect(d.sent).toEqual([]);
    }
  });

  it("drops a report off the allowlist instead of sending it", () => {
    const d = deps();
    const [item] = report.$exception_list;
    sendException(
      { ...report, $exception_list: [{ ...item, value: "0123456789012" as never }] },
      d,
    );
    sendException({ ...report, url: "https://nobslabels.com/app" } as never, d);
    expect(d.sent).toEqual([]);
  });

  it("drops the outermost frames until the body fits", () => {
    const d = deps();
    const [item] = report.$exception_list;
    const frame = {
      ...item.stacktrace.frames[1]!,
      filename: `/assets/${"a".repeat(60)}.js`,
      function: "f".repeat(64),
      colno: 99_999_999,
    };
    const frames = Array.from({ length: 30 }, (_, i) => ({ ...frame, lineno: i + 1 }));
    sendException(
      { ...report, $exception_list: [{ ...item, stacktrace: { type: "raw", frames } }] },
      d,
    );
    const [, body] = d.sent[0]!;
    expect(new TextEncoder().encode(body).length).toBeLessThanOrEqual(MAX_BODY_BYTES);
    const sent = JSON.parse(body).properties.$exception_list[0].stacktrace.frames;
    expect(sent.length).toBeLessThan(30);
    // The innermost frame, where it went wrong, is kept.
    expect(sent.at(-1).lineno).toBe(30);
  });

  it("never throws, whatever fails", () => {
    const d = deps({
      send: () => {
        throw new Error("offline");
      },
    });
    expect(() => sendException(report, d)).not.toThrow();
  });
});

describe("track", () => {
  it("is off in builds without SITE_TELEMETRY, which tests are", () => {
    expect(TELEMETRY_BUILD).toBe(false);
    expect(() => track("print_result", { transport: "dialog" })).not.toThrow();
  });
});

describe("the choice", () => {
  const storage = () => {
    const map = new Map<string, string>();
    return {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => void map.set(key, value),
      map,
    };
  };

  it("is on until turned off, and remembered", () => {
    const s = storage();
    expect(readTelemetryChoice(s)).toBe(true);
    storeTelemetryChoice(false, s);
    expect(s.map.get(TELEMETRY_KEY)).toBe("0");
    expect(readTelemetryChoice(s)).toBe(false);
    storeTelemetryChoice(true, s);
    expect(readTelemetryChoice(s)).toBe(true);
    expect(readTelemetryChoice(null)).toBe(true);
  });

  it("treats Global Privacy Control as off", () => {
    expect(privacySignal({ globalPrivacyControl: true })).toBe(true);
    expect(privacySignal({ globalPrivacyControl: false })).toBe(false);
    expect(privacySignal({})).toBe(false);
    expect(privacySignal(undefined)).toBe(false);
  });
});

describe("sessionId", () => {
  it("is 16 random hex digits, the same for the whole page load", () => {
    expect(sessionId()).toMatch(/^[0-9a-f]{16}$/);
    expect(sessionId()).toBe(sessionId());
  });

  it("is kept for the tab, so the landing page and the editor share it", async () => {
    const kept = new Map([[SESSION_KEY, "0123456789abcdef"]]);
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    };
    vi.resetModules();
    const next = await import("./telemetry.ts");
    expect(next.sessionId(storage)).toBe("0123456789abcdef");

    // Anything else found there is replaced, never sent.
    kept.set(SESSION_KEY, "Ada Lovelace");
    vi.resetModules();
    const other = await import("./telemetry.ts");
    expect(other.sessionId(storage)).toMatch(/^[0-9a-f]{16}$/);
    expect(kept.get(SESSION_KEY)).toBe(other.sessionId(storage));
  });
});
