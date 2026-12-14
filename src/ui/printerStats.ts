/**
 * The anonymous printer stats' events, built from what the editor has at hand
 * (src/site/telemetry.ts sends them; telemetryEvents.ts is the allowlist).
 *
 * Every value is derived here from the printer's identity, its saved language
 * and the label's stock: never from what is on the label. Each helper returns
 * only allowlisted properties, and a test checks that.
 */

import { isLabelSizeId, documentGeometry } from "../core/label.ts";
import type { LabelDocument } from "../core/document.ts";
import type { PrintErrorCode, PrintResult } from "../core/transport.ts";
import { reportPrintError } from "../site/crashReports.ts";
import { track } from "../site/telemetry.ts";
import type { EventProps } from "../site/telemetryEvents.ts";
import {
  effectiveLanguage,
  isReceiptWidth,
  loadProfile,
  type DeviceIdentity,
} from "../transports/webusb/profile.ts";

type PrinterProps = Pick<
  EventProps<"print_result">,
  "vendor_id" | "product_id" | "language" | "language_source"
>;
type LabelProps = Pick<EventProps<"print_result">, "dpi" | "width_mm" | "height_mm" | "stock">;

/**
 * The printer's USB ids and the language it is used in, and whether that is
 * the person's pick or the suggestion. A serial port gives its adapter's ids.
 */
export function printerProps(device: DeviceIdentity | null, receiptStock: boolean): PrinterProps {
  const profile = loadProfile(device);
  return {
    vendor_id: device?.vendorId,
    product_id: device?.productId,
    language: effectiveLanguage(profile, device, receiptStock),
    language_source: profile.language === undefined ? "suggested" : "chosen",
  };
}

/**
 * The printer part of an event for a print route: the text queue only ever
 * carries ZPL, and the dialog goes through the OS driver, so it has no
 * printer language of ours.
 */
function routeProps(
  transport: "usb" | "serial" | "dialog" | "textqueue",
  device: DeviceIdentity | null,
  doc: LabelDocument,
): PrinterProps {
  if (transport === "dialog") return {};
  if (transport === "textqueue") return { language: "zpl" };
  return printerProps(device, isReceiptDoc(doc));
}

/** The label's size in whole millimetres, its DPI, and its stock preset (or "custom"). */
export function labelProps(doc: LabelDocument): LabelProps {
  const geometry = documentGeometry(doc);
  return {
    dpi: geometry.dpi,
    width_mm: Math.round(geometry.widthIn * 25.4),
    height_mm: Math.round(geometry.heightIn * 25.4),
    stock: isLabelSizeId(doc.sizeId) ? doc.sizeId : "custom",
  };
}

/** Whether the label is receipt paper, which can change the suggested language. */
export function isReceiptDoc(doc: LabelDocument): boolean {
  const geometry = documentGeometry(doc);
  return isReceiptWidth(geometry.widthPx, geometry.dpi);
}

export function copiesBucket(copies: number): NonNullable<EventProps<"print_result">["copies"]> {
  if (copies <= 1) return "1";
  if (copies <= 5) return "2-5";
  if (copies <= 20) return "6-20";
  return "21+";
}

export function recordsBucket(records: number): NonNullable<EventProps<"print_result">["records"]> {
  if (records <= 1) return "1";
  if (records <= 10) return "2-10";
  if (records <= 100) return "11-100";
  return "101+";
}

/** A failed print's code; the message is never sent. */
export function errorCode(result: PrintResult): PrintErrorCode {
  return result.code ?? (result.reason === "access-denied" ? "access_denied" : "unknown");
}

/** The outcome part of an event: ok, or error and its code. */
export function resultProps(
  result: PrintResult | PrintErrorCode,
): Pick<EventProps<"print_result">, "result" | "error_code"> {
  if (typeof result === "string") return { result: "error", error_code: result };
  return result.ok ? { result: "ok" } : { result: "error", error_code: errorCode(result) };
}

/** A USB printer or serial port was picked. */
export function reportConnected(
  transport: "usb" | "serial",
  device: DeviceIdentity,
  receiptStock: boolean,
): void {
  try {
    track("printer_connected", { transport, ...printerProps(device, receiptStock) });
  } catch {
    // Stats never get in the way.
  }
}

/** The Printer tab's Test print finished (or failed). */
export function reportTestPrint(
  transport: "usb" | "serial" | "textqueue",
  device: DeviceIdentity | null,
  doc: LabelDocument,
  result: PrintResult | PrintErrorCode,
): void {
  try {
    track("test_print", {
      transport,
      ...routeProps(transport, device, doc),
      ...labelProps(doc),
      ...resultProps(result),
    });
  } catch {
    // Stats never get in the way.
  }
}

/** A print from the Print button finished (or failed). */
export function reportPrint(options: {
  transport: "usb" | "serial" | "dialog" | "textqueue";
  /** The printer, for USB and serial; null for the dialog and the text queue. */
  device: DeviceIdentity | null;
  doc: LabelDocument;
  copies: number;
  records: number;
  result: PrintResult | PrintErrorCode;
}): void {
  try {
    const { transport, device, doc } = options;
    track("print_result", {
      transport,
      ...routeProps(transport, device, doc),
      ...labelProps(doc),
      copies: copiesBucket(options.copies),
      records: recordsBucket(options.records),
      ...resultProps(options.result),
    });
  } catch {
    // Stats never get in the way.
  }
}

/**
 * A print or test print threw (a bug of ours): its crash report, with the
 * print's route and printer language and the code its stats event gets.
 */
export function reportPrintCrash(
  error: unknown,
  options: {
    transport: "usb" | "serial" | "dialog" | "textqueue";
    device: DeviceIdentity | null;
    doc: LabelDocument;
    code: "render_failed" | "crashed";
  },
): void {
  try {
    const { transport, device, doc, code } = options;
    const { language } = routeProps(transport, device, doc);
    reportPrintError(error, { transport, ...(language ? { language } : {}) }, code);
  } catch {
    // Reports never get in the way.
  }
}
