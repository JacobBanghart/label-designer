/**
 * Direct-to-printer transport over Web Serial.
 *
 * For printers that appear as a serial (COM) port rather than as a USB
 * printer: USB CDC-ACM devices, Bluetooth printers paired as a serial port,
 * and printers whose vendor installs a virtual COM port driver. Same bytes as
 * the USB transport -- TSPL, ZPL or ESC/POS from the printer's profile
 * (../webusb/profile.ts) -- written to the port instead of a bulk endpoint.
 *
 * Matters most on Windows, where WebUSB cannot open printer-class devices at
 * all (../webusb/windows.ts) but a COM port is open to any program. Works the
 * same on macOS, Linux and ChromeOS.
 *
 * Chrome and Edge only (Web Serial); the Serial option is hidden elsewhere.
 * The types below are the slice of the Web Serial API used here, declared
 * locally because TypeScript's DOM library does not include it.
 */

import type { MonoRaster } from "../../core/raster.ts";
import {
  registerTransport,
  type PrintErrorCode,
  type PrintOptions,
  type PrintResult,
  type PrintTransport,
  type TransportCaps,
} from "../../core/transport.ts";
import { DPI } from "../../core/units.ts";
import { t } from "../../i18n/index.ts";
import { encodeLabels, profileKey, type DeviceIdentity } from "../webusb/profile.ts";

export interface SerialPortInfoLike {
  usbVendorId?: number;
  usbProductId?: number;
  /** A Bluetooth RFCOMM port's service class UUID (Chrome 117+). */
  bluetoothServiceClassId?: number | string;
}

export interface SerialPortLike {
  getInfo(): SerialPortInfoLike;
  open(options: { baudRate: number; flowControl?: FlowControl }): Promise<void>;
  close(): Promise<void>;
  readonly writable: WritableStream<Uint8Array> | null;
  forget?(): Promise<void>;
}

interface SerialLike extends EventTarget {
  getPorts(): Promise<SerialPortLike[]>;
  requestPort(options?: object): Promise<SerialPortLike>;
}

export type FlowControl = "none" | "hardware";

/** How to talk to a port. Only a real RS-232 line cares; USB and Bluetooth ports ignore it. */
export interface SerialOptions {
  baudRate: number;
  flowControl: FlowControl;
}

/** 9600 baud: the factory setting of most serial thermal printers. */
export const DEFAULT_SERIAL_OPTIONS: SerialOptions = { baudRate: 9600, flowControl: "none" };

export const BAUD_RATES = [9600, 19200, 38400, 57600, 115200] as const;

function serial(): SerialLike | null {
  if (typeof navigator === "undefined") return null;
  const api = (navigator as { serial?: SerialLike }).serial;
  return api ?? null;
}

/** Whether this browser has Web Serial. The Serial option is hidden where it does not. */
export function isWebSerialSupported(): boolean {
  return serial() !== null;
}

/** A port's identity for its printer profile and options; see DeviceIdentity. */
export function portIdentity(port: SerialPortLike): DeviceIdentity {
  const info = port.getInfo();
  const bluetooth = info.bluetoothServiceClassId;
  return {
    port: "serial",
    vendorId: info.usbVendorId,
    productId: info.usbProductId,
    bluetoothService: bluetooth === undefined ? undefined : String(bluetooth),
  };
}

const hex4 = (value: number) => value.toString(16).padStart(4, "0");

/**
 * A name for a port. Web Serial gives no port name (no "COM3"), only the USB
 * ids of its adapter, or a Bluetooth service.
 */
export function portName(port: SerialPortLike): string {
  const info = port.getInfo();
  if (info.usbVendorId !== undefined && info.usbProductId !== undefined) {
    return t("print.transport.usbSerial", {
      id: `${hex4(info.usbVendorId)}:${hex4(info.usbProductId)}`,
    });
  }
  if (info.bluetoothServiceClassId !== undefined) return t("print.transport.bluetoothSerial");
  return t("print.serial.heading");
}

/* ------------------------------------------------------------------------- */
/* Storage                                                                    */
/* ------------------------------------------------------------------------- */

const LAST_PORT_KEY = "label-designer:serial-last-port";
const OPTIONS_PREFIX = "label-designer:serial-options:";

function optionsKey(port: SerialPortLike): string {
  return OPTIONS_PREFIX + profileKey(portIdentity(port));
}

export function loadSerialOptions(port: SerialPortLike): SerialOptions {
  try {
    const raw = localStorage.getItem(optionsKey(port));
    const saved = raw ? (JSON.parse(raw) as Partial<SerialOptions>) : {};
    return {
      baudRate:
        typeof saved.baudRate === "number" && saved.baudRate > 0
          ? saved.baudRate
          : DEFAULT_SERIAL_OPTIONS.baudRate,
      flowControl: saved.flowControl === "hardware" ? "hardware" : "none",
    };
  } catch {
    return { ...DEFAULT_SERIAL_OPTIONS };
  }
}

export function saveSerialOptions(port: SerialPortLike, options: SerialOptions): void {
  try {
    localStorage.setItem(optionsKey(port), JSON.stringify(options));
  } catch {
    // A lost preference is not worth interrupting a print for.
  }
}

function rememberPicked(port: SerialPortLike): void {
  try {
    localStorage.setItem(LAST_PORT_KEY, profileKey(portIdentity(port)));
  } catch {
    // Storage blocked: fall back to the first granted port.
  }
}

function lastPicked(): string | null {
  try {
    return localStorage.getItem(LAST_PORT_KEY);
  } catch {
    return null;
  }
}

/** Forget which port was picked, so Print stops going to serial. */
function clearPicked(): void {
  try {
    localStorage.removeItem(LAST_PORT_KEY);
  } catch {
    // Nothing remembered to clear.
  }
}

/* ------------------------------------------------------------------------- */
/* Ports                                                                      */
/* ------------------------------------------------------------------------- */

/**
 * The port Print goes to: the one picked last, among the ports this site may
 * use. Null until a port has been picked here (granted ports alone do not
 * count: Chrome keeps grants after Disconnect on browsers without forget()).
 */
export async function getGrantedPort(): Promise<SerialPortLike | null> {
  const api = serial();
  const last = lastPicked();
  if (!api || !last) return null;
  const ports = await api.getPorts();
  return ports.find((port) => profileKey(portIdentity(port)) === last) ?? null;
}

/** Report the picked port (or null), now and as ports come and go. Returns an unsubscribe. */
export function watchGrantedPort(onChange: (port: SerialPortLike | null) => void): () => void {
  const api = serial();
  if (!api) return () => {};
  let live = true;
  const refresh = () => {
    void getGrantedPort()
      .then((port) => {
        if (live) onChange(port);
      })
      .catch(() => {
        if (live) onChange(null);
      });
  };
  refresh();
  api.addEventListener("connect", refresh);
  api.addEventListener("disconnect", refresh);
  return () => {
    live = false;
    api.removeEventListener("connect", refresh);
    api.removeEventListener("disconnect", refresh);
  };
}

/** What to tell the user when the port chooser fails; null when it was just closed. */
export function requestPortError(err: unknown): string | null {
  const name = err instanceof DOMException || err instanceof Error ? err.name : "";
  const message = err instanceof Error ? err.message : String(err);
  if (name === "NotFoundError") return null;
  if (name === "SecurityError" || name === "NotAllowedError") {
    return t("print.transport.serialBlocked");
  }
  return t("print.transport.serialPickFailed", { message });
}

/**
 * Prompt the user to pick a serial port. Resolves to null when the chooser is
 * closed without a pick; other failures throw with a message for the user.
 * Must run from a click.
 */
export async function requestPort(): Promise<SerialPortLike | null> {
  const api = serial();
  if (!api) return null;
  try {
    const port = await api.requestPort();
    rememberPicked(port);
    return port;
  } catch (err) {
    const message = requestPortError(err);
    if (message === null) return null;
    throw new Error(message, { cause: err });
  }
}

/** Stop printing to a port, and revoke the site's access where the browser can. */
export async function forgetPort(port: SerialPortLike): Promise<void> {
  clearPicked();
  try {
    await port.forget?.();
  } catch {
    // Access stays granted, but Print no longer goes to the port.
  }
}

/** Whether a port would not open because another program has it. */
function portInUse(err: unknown): boolean {
  const name = err instanceof DOMException || err instanceof Error ? err.name : "";
  const message = err instanceof Error ? err.message : String(err);
  return name === "NetworkError" || /failed to open/i.test(message);
}

/** What to tell the user when a port will not open. */
export function openPortError(err: unknown): string {
  if (portInUse(err)) return t("print.transport.serialInUse");
  const message = err instanceof Error ? err.message : String(err);
  return t("print.transport.serialOpenFailed", { message });
}

/** The same, as a code for the printer stats. */
export function openPortErrorCode(err: unknown): PrintErrorCode {
  return portInUse(err) ? "port_in_use" : "port_open_failed";
}

/** Written in pieces so a slow port's buffer is never handed a whole label at once. */
const CHUNK_BYTES = 4 * 1024;

/**
 * Open the port, write the bytes, wait for them to drain, close it. Opened per
 * print rather than held, so another program can use the port in between.
 */
export async function sendToPort(
  port: SerialPortLike,
  bytes: Uint8Array,
  options: SerialOptions,
): Promise<PrintResult> {
  try {
    // Left open by a print that failed midway: close it so the options apply.
    if (port.writable) await port.close().catch(() => {});
    await port.open({ baudRate: options.baudRate, flowControl: options.flowControl });
  } catch (err) {
    return { ok: false, code: openPortErrorCode(err), message: openPortError(err) };
  }
  if (!port.writable) {
    await port.close().catch(() => {});
    return {
      ok: false,
      code: "port_not_writable",
      message: t("print.transport.serialNotWritable"),
    };
  }
  const writer = port.writable.getWriter();
  try {
    for (let offset = 0; offset < bytes.length; offset += CHUNK_BYTES) {
      await writer.ready;
      await writer.write(bytes.slice(offset, offset + CHUNK_BYTES));
    }
    // Resolves once everything written has gone out to the port.
    await writer.close();
    return { ok: true };
  } catch (err) {
    await writer.abort().catch(() => {});
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      code: "write_failed",
      message: t("print.transport.serialStopped", { message }),
    };
  } finally {
    writer.releaseLock();
    await port.close().catch(() => {});
  }
}

async function printTo(rasters: readonly MonoRaster[], copies: number): Promise<PrintResult> {
  const port = await getGrantedPort();
  if (!port) return { ok: false, code: "no_printer", message: t("print.transport.noSerial") };
  const bytes = encodeLabels(portIdentity(port), rasters, copies);
  return sendToPort(port, bytes, loadSerialOptions(port));
}

export const webSerialTransport: PrintTransport = {
  id: "webserial",
  label: "Direct to printer (serial port)",

  async isAvailable(): Promise<boolean> {
    return (await getGrantedPort()) !== null;
  },

  capabilities(): TransportCaps {
    return { dpi: DPI, maxWidthPx: null, usesSystemDialog: false };
  },

  print(raster: MonoRaster, options: PrintOptions): Promise<PrintResult> {
    return printTo([raster], options.copies);
  },

  // One stream for a merge run, as over USB: each label is a complete job.
  printBatch(rasters, options): Promise<PrintResult> {
    return printTo(rasters, options.copies);
  },
};

registerTransport(webSerialTransport);
