import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { LabelDocument } from "../core/document.ts";
import { createBarcodeElement, createDocument, createTextElement } from "../editor/operations.ts";
import { checkProperties, COMMON, EVENTS, type EventName } from "../site/telemetryEvents.ts";

const sent = vi.hoisted(() => [] as { event: string; props: Record<string, unknown> }[]);

// Tests build without SITE_TELEMETRY, so the real track() sends nothing: catch
// what would have gone instead.
vi.mock("../site/telemetry.ts", () => ({
  track: (event: string, props: Record<string, unknown>) => void sent.push({ event, props }),
}));

const {
  copiesBucket,
  errorCode,
  labelProps,
  printerProps,
  recordsBucket,
  reportConnected,
  reportPrint,
  reportTestPrint,
} = await import("./printerStats.ts");

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

/** A label full of things that must never be sent. */
function privateLabel(): LabelDocument {
  const doc = { ...createDocument("4x6"), name: "Ada Lovelace's secret shipment" };
  const text = { ...createTextElement(doc, "Ada Lovelace, 12 Analytical Way"), name: "Recipient" };
  const barcode = { ...createBarcodeElement(doc, "code128"), value: "1Z999AA10123456784" };
  return { ...doc, elements: [text, barcode] };
}

const zebra = { vendorId: 0x0a5f, productId: 0x0164, serialNumber: "SERIAL-SECRET-1" };

/** Every property must be on the event's list, with an allowed value. */
function expectAllowed(event: EventName, props: Record<string, unknown>) {
  const allowed = new Set([...Object.keys(COMMON), ...Object.keys(EVENTS[event])]);
  for (const key of Object.keys(props)) expect(allowed, `${event}.${key}`).toContain(key);
  expect(checkProperties(event, props), event).not.toBeNull();
}

describe("printer stats events", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", fakeStorage());
    sent.length = 0;
  });

  it("carry only allowlisted properties, and nothing from the label or printer serial", () => {
    const doc = privateLabel();
    reportConnected("usb", zebra, false);
    reportTestPrint("usb", zebra, doc, { ok: true });
    reportTestPrint("textqueue", { port: "text-queue" }, doc, { ok: false, message: "Ada" });
    reportPrint({
      transport: "usb",
      device: zebra,
      doc,
      copies: 3,
      records: 40,
      result: { ok: true },
    });
    reportPrint({
      transport: "serial",
      device: { port: "serial", vendorId: 0x0403, productId: 0x6001 },
      doc,
      copies: 1,
      records: 1,
      result: { ok: false, reason: "access-denied", message: "Access denied: Ada's printer" },
    });
    reportPrint({
      transport: "dialog",
      device: null,
      doc,
      copies: 1,
      records: 1,
      result: "render_failed",
    });

    expect(sent.map((s) => s.event)).toEqual([
      "printer_connected",
      "test_print",
      "test_print",
      "print_result",
      "print_result",
      "print_result",
    ]);
    for (const { event, props } of sent) {
      expectAllowed(event as EventName, props);
      const json = JSON.stringify(props);
      expect(json).not.toMatch(/Ada|Lovelace|Analytical|Recipient|1Z999|secret/i);
      expect(json).not.toContain("SERIAL-SECRET");
    }
  });

  it("describe the printer and the label", () => {
    reportPrint({
      transport: "usb",
      device: zebra,
      doc: privateLabel(),
      copies: 3,
      records: 40,
      result: { ok: true },
    });
    expect(sent[0]!.props).toEqual({
      transport: "usb",
      vendor_id: 0x0a5f,
      product_id: 0x0164,
      language: "zpl",
      language_source: "suggested",
      dpi: 203,
      width_mm: 102,
      height_mm: 152,
      stock: "4x6",
      copies: "2-5",
      records: "11-100",
      result: "ok",
    });
  });

  it("say the text queue is ZPL and the dialog has no printer language", () => {
    const doc = privateLabel();
    reportTestPrint("textqueue", { port: "text-queue" }, doc, { ok: true });
    reportPrint({
      transport: "dialog",
      device: null,
      doc,
      copies: 1,
      records: 1,
      result: { ok: true },
    });
    expect(sent[0]!.props.language).toBe("zpl");
    expect(sent[1]!.props).not.toHaveProperty("language");
    expect(sent[1]!.props).not.toHaveProperty("vendor_id");
  });

  it("tell a picked language from a suggested one", () => {
    expect(printerProps(zebra, false).language_source).toBe("suggested");
    localStorage.setItem(
      "label-designer:printer:0a5f:0164:SERIAL-SECRET-1",
      JSON.stringify({ language: "tspl" }),
    );
    expect(printerProps(zebra, false)).toMatchObject({
      language: "tspl",
      language_source: "chosen",
    });
  });

  it("send custom stock as custom", () => {
    const doc = {
      ...createDocument(),
      sizeId: "custom" as const,
      customSize: { shape: "rect" as const, widthIn: 2, heightIn: 1 },
    };
    expect(labelProps(doc)).toEqual({ dpi: 203, width_mm: 51, height_mm: 25, stock: "custom" });
  });
});

describe("buckets and codes", () => {
  it("bucket copies and records", () => {
    expect([1, 2, 5, 6, 20, 21, 500].map(copiesBucket)).toEqual([
      "1",
      "2-5",
      "2-5",
      "6-20",
      "6-20",
      "21+",
      "21+",
    ]);
    expect([1, 2, 10, 11, 100, 101].map(recordsBucket)).toEqual([
      "1",
      "2-10",
      "2-10",
      "11-100",
      "11-100",
      "101+",
    ]);
  });

  it("send a failure's code, never its message", () => {
    expect(errorCode({ ok: false, code: "port_in_use", message: "COM3 busy" })).toBe("port_in_use");
    expect(errorCode({ ok: false, reason: "access-denied" })).toBe("access_denied");
    expect(errorCode({ ok: false, message: "something" })).toBe("unknown");
  });
});
