import { describe, expect, it } from "vite-plus/test";

import { LABEL_SIZES } from "../core/label.ts";
import { PRINT_ERROR_CODES } from "../core/printErrors.ts";
import { LOCALES } from "../i18n/locales.ts";
import { BAD_REPORTS, REPORT_BODY } from "./crashReportFixtures.ts";
import {
  checkException,
  checkIngestBody,
  checkProperties,
  COMMON,
  EVENT_NAMES,
  EVENTS,
  STOCK_IDS,
  UI_LANGUAGES,
  type FieldSpec,
} from "./telemetryEvents.ts";

/** A value each kind of field accepts. */
function sample(spec: FieldSpec): string | number | boolean {
  if (spec.kind === "enum") return spec.values[0]!;
  if (spec.kind === "int") return spec.min;
  if (spec.kind === "bool") return true;
  return "abc1234-m4x2k3la";
}

/** Every field of an event, each with a value it accepts. */
function fullEvent(event: (typeof EVENT_NAMES)[number]): Record<string, string | number | boolean> {
  const fields: Record<string, FieldSpec> = { ...COMMON, ...EVENTS[event] };
  return Object.fromEntries(Object.entries(fields).map(([key, spec]) => [key, sample(spec)]));
}

/** What must never get through any field: label text, names, URLs, files. */
const PRIVATE = [
  "Ada Lovelace",
  "SKU-12345 Blue widget",
  "https://example.com/label.pdf",
  "blob:https://nobslabels.com/1234",
  "data:image/png;base64,AAAA",
  "shipping-label.pdf",
  "0123456789012",
  "C:\\Users\\someone\\labels.csv",
  "Error: bad barcode value 'ABC'",
  "192.168.1.20",
  "",
  " ",
  "x".repeat(200),
];

describe("the allowlist", () => {
  it("has the two usage events and the three printer events", () => {
    expect(EVENT_NAMES).toEqual([
      "page_view",
      "action",
      "printer_connected",
      "test_print",
      "print_result",
    ]);
  });

  it("knows every language the app has", () => {
    expect([...UI_LANGUAGES].sort()).toEqual([...LOCALES].sort());
  });

  it("accepts every listed field with an allowed value", () => {
    for (const event of EVENT_NAMES) {
      const props = fullEvent(event);
      expect(checkProperties(event, props), event).toEqual(props);
    }
  });

  it("drops an event that carries any property not on its list", () => {
    for (const event of EVENT_NAMES) {
      for (const extra of ["label_text", "name", "url", "file_name", "barcode", "$ip", "ip"]) {
        expect(checkProperties(event, { ...fullEvent(event), [extra]: "x" }), extra).toBeNull();
      }
    }
    // A field allowed on one event is not allowed on another.
    expect(checkProperties("printer_connected", { copies: "1" })).toBeNull();
    expect(checkProperties("test_print", { records: "1" })).toBeNull();
  });

  it("lets no field hold free text", () => {
    for (const event of EVENT_NAMES) {
      const fields: Record<string, FieldSpec> = { ...COMMON, ...EVENTS[event] };
      for (const key of Object.keys(fields)) {
        for (const value of PRIVATE) {
          expect(checkProperties(event, { [key]: value }), `${event}.${key} = ${value}`).toBeNull();
        }
      }
    }
  });

  it("only takes numbers in range, and no objects or arrays", () => {
    for (const bad of [-1, 0x10000, 1.5, Number.NaN, "1", null, true, [1], { a: 1 }]) {
      expect(
        checkProperties("printer_connected", { vendor_id: bad }),
        JSON.stringify(bad),
      ).toBeNull();
    }
    expect(checkProperties("test_print", { width_mm: 0 })).toBeNull();
    expect(checkProperties("test_print", { width_mm: 102 })).toEqual({ width_mm: 102 });
  });

  it("lists exactly the stock presets, and custom", () => {
    expect([...STOCK_IDS].sort()).toEqual([...LABEL_SIZES.map((size) => size.id), "custom"].sort());
  });

  it("takes the build ids vite.config.ts makes", () => {
    for (const id of ["local-m4x2k3la", "abc1234-m4x2k3la"]) {
      expect(checkProperties("print_result", { app_version: id }), id).not.toBeNull();
    }
  });

  it("takes every print error code", () => {
    for (const code of PRINT_ERROR_CODES) {
      expect(checkProperties("print_result", { error_code: code })).not.toBeNull();
    }
    expect(checkProperties("print_result", { error_code: "Access denied." })).toBeNull();
  });

  it("is not fooled by inherited keys", () => {
    expect(checkProperties("print_result", JSON.parse('{"__proto__": {"x": 1}}'))).toBeNull();
    expect(checkProperties("print_result", { toString: "x" })).toBeNull();
  });
});

describe("checkIngestBody", () => {
  const good = {
    event: "print_result",
    session: "0123456789abcdef",
    properties: { transport: "dialog", result: "ok" },
  };

  it("passes one allowed event", () => {
    expect(checkIngestBody(good)).toEqual(good);
  });

  it("drops anything else", () => {
    for (const body of [
      null,
      "text",
      [good],
      { ...good, extra: 1 },
      { ...good, event: "pageview" },
      { ...good, event: "toString" },
      { ...good, session: "not-a-session" },
      { ...good, session: "0123456789ABCDEF" },
      { ...good, properties: { ...good.properties, label: "Ada" } },
      { ...good, properties: null },
      { event: good.event, session: good.session },
    ]) {
      expect(checkIngestBody(body), JSON.stringify(body)).toBeNull();
    }
  });
});

describe("crash reports ($exception)", () => {
  it("passes a report of the allowed shape, unchanged", () => {
    expect(checkIngestBody(REPORT_BODY)).toEqual(REPORT_BODY);
  });

  it("drops a report with a message, a URL, a foreign frame or any extra key", () => {
    expect(BAD_REPORTS.length).toBeGreaterThan(40);
    for (const [why, body] of BAD_REPORTS) expect(checkIngestBody(body), why).toBeNull();
  });

  it("takes the error codes as the value, and nothing else", () => {
    for (const value of ["message not sent", ...PRINT_ERROR_CODES]) {
      const item = { ...REPORT_BODY.properties.$exception_list[0], value };
      expect(checkException({ $exception_list: [item] }), value).not.toBeNull();
    }
  });

  it("lets no property beside the list hold free text", () => {
    for (const key of ["during_print", "transport", "language", "app_version", "browser", "os"]) {
      for (const value of PRIVATE) {
        const props = { ...REPORT_BODY.properties, [key]: value };
        expect(checkException(props), `${key} = ${value}`).toBeNull();
      }
    }
  });

  it("is not fooled by inherited keys", () => {
    const props = JSON.parse(
      `{"$exception_list": ${JSON.stringify(REPORT_BODY.properties.$exception_list)}, "__proto__": {"x": 1}}`,
    ) as unknown;
    expect(checkException(props)).toBeNull();
  });

  it("is not a printer event, and printer events can't carry its fields", () => {
    expect(EVENT_NAMES).not.toContain("$exception");
    expect(checkProperties("print_result", { during_print: true })).toBeNull();
  });
});
