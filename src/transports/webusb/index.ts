/**
 * Direct-to-printer transport over WebUSB.
 *
 * Sends the printer's own command language -- TSPL, ZPL or ESC/POS, per
 * printer (profile.ts) -- straight to its bulk endpoint, skipping the print
 * dialog, CUPS, and the vendor driver entirely. That matters because every
 * failure this project hit while printing lived in one of those layers:
 * Chrome's paper handling, CUPS filters, and a driver that silently rotated 2x1
 * media 180 degrees with no way for a web page to correct it.
 *
 * Speaking the printer's language ourselves turns each of those into a
 * parameter we set.
 *
 * WHAT THIS COSTS: the browser can only claim an interface the operating system
 * is not holding. On Linux the kernel's usblp module claims printer-class
 * devices, so the printer must be detached from it first -- which also removes
 * it from CUPS. See docs/direct-usb.md.
 */

import type { MonoRaster } from "../../core/raster.ts";
import { DPI } from "../../core/units.ts";
import { t } from "../../i18n/index.ts";
import {
  registerTransport,
  type PrintOptions,
  type PrintResult,
  type PrintTransport,
  type TransportCaps,
} from "../../core/transport.ts";
import { encodeLabels, profileKey, RECEIPT_MAKERS } from "./profile.ts";
import { isAccessDenied, isWindows, windowsUsbBlocked } from "./windows.ts";

/** USB printer class. Devices exposing it are candidates for direct printing. */
const USB_CLASS_PRINTER = 0x07;

export function isWebUsbSupported(): boolean {
  return typeof navigator !== "undefined" && "usb" in navigator;
}

/** Which granted printer was picked last, so it stays the Print target. */
const LAST_DEVICE_KEY = "label-designer:usb-last-device";

function rememberPicked(device: USBDevice): void {
  try {
    localStorage.setItem(LAST_DEVICE_KEY, profileKey(device));
  } catch {
    // Storage blocked: fall back to the first granted printer.
  }
}

function lastPicked(): string | null {
  try {
    return localStorage.getItem(LAST_DEVICE_KEY);
  } catch {
    return null;
  }
}

/**
 * A device the user has already granted this origin access to: the one picked
 * last when several are, since each printer has its own language and settings.
 */
export async function getGrantedDevice(): Promise<USBDevice | null> {
  if (!isWebUsbSupported()) return null;
  const devices = await navigator.usb.getDevices();
  const last = lastPicked();
  return devices.find((d) => profileKey(d) === last) ?? devices[0] ?? null;
}

/**
 * Report the granted printer that is plugged in (or null), now and whenever one is
 * connected or unplugged. Returns an unsubscribe function.
 *
 * The app decides between direct USB and the print dialog from this, so it has
 * to be known from page load -- not only once the Printer tab has been opened --
 * and has to follow the cable, or Print keeps aiming at a printer that is gone.
 */
export function watchGrantedDevice(onChange: (device: USBDevice | null) => void): () => void {
  if (!isWebUsbSupported()) return () => {};
  let live = true;
  const refresh = () => {
    void getGrantedDevice()
      .then((device) => {
        if (live) onChange(device);
      })
      .catch(() => {
        if (live) onChange(null);
      });
  };
  refresh();
  navigator.usb.addEventListener("connect", refresh);
  navigator.usb.addEventListener("disconnect", refresh);
  return () => {
    live = false;
    navigator.usb.removeEventListener("connect", refresh);
    navigator.usb.removeEventListener("disconnect", refresh);
  };
}

/**
 * What to tell the user when the printer chooser fails, or null when it did
 * not really fail: the user closed it without picking (Chrome's NotFoundError,
 * "No device selected.").
 *
 * Every failure used to be treated as that, so a blocked permission or a
 * printer held by another program looked like nothing happening at all.
 */
export function requestDeviceError(err: unknown): string | null {
  const name = err instanceof DOMException || err instanceof Error ? err.name : "";
  const message = err instanceof Error ? err.message : String(err);
  if (name === "NotFoundError") {
    if (!message || /no device selected/i.test(message)) return null;
    return t("print.transport.usbNotFound");
  }
  if (name === "SecurityError" || name === "NotAllowedError") {
    return t("print.transport.usbBlocked");
  }
  if (
    name === "InvalidStateError" ||
    name === "NetworkError" ||
    /in use|busy|claim/i.test(message)
  ) {
    return t("print.transport.usbInUse");
  }
  return t("print.transport.usbConnectFailed", { message });
}

/**
 * Prompt the user to pick a printer.
 *
 * Resolves to null when the user closes the chooser without picking; any
 * other failure throws, with a message for the user (requestDeviceError).
 * Must be called from a user gesture -- browsers refuse the chooser otherwise.
 */
export async function requestDevice(): Promise<USBDevice | null> {
  if (!isWebUsbSupported()) return null;
  try {
    const device = await navigator.usb.requestDevice({
      filters: [
        { classCode: USB_CLASS_PRINTER },
        ...RECEIPT_MAKERS.map((vendorId) => ({ vendorId })),
      ],
    });
    rememberPicked(device);
    return device;
  } catch (err) {
    const message = requestDeviceError(err);
    if (message === null) return null;
    throw new Error(message, { cause: err });
  }
}

/**
 * Revoke this site's access to a printer, so it stops being the Print target.
 *
 * Only re-pairing (Connect printer, a user gesture) gives it back. Returns
 * false where the browser cannot forget a device (Chrome before 101).
 */
export async function forgetDevice(device: USBDevice): Promise<boolean> {
  if (typeof device.forget !== "function") return false;
  try {
    await device.forget();
    return true;
  } catch {
    return false;
  }
}

interface Endpoint {
  interfaceNumber: number;
  endpointNumber: number;
}

/**
 * Find the printer's bulk OUT endpoint.
 *
 * Searched rather than hardcoded: the reference printer uses interface 0 and
 * endpoint 2, but that is a fact about one device, not about printers.
 */
function findBulkOut(device: USBDevice): Endpoint | null {
  // A printer-class interface first; failing that, a vendor-specific one, which
  // is how Epson TM printers present themselves in their default USB mode.
  return (
    findBulkOutOfClass(device, USB_CLASS_PRINTER) ?? findBulkOutOfClass(device, USB_CLASS_VENDOR)
  );
}

/** Vendor-specific USB class. */
const USB_CLASS_VENDOR = 0xff;

function findBulkOutOfClass(device: USBDevice, interfaceClass: number): Endpoint | null {
  for (const config of device.configurations) {
    for (const iface of config.interfaces) {
      for (const alt of iface.alternates) {
        if (alt.interfaceClass !== interfaceClass) continue;
        for (const endpoint of alt.endpoints) {
          if (endpoint.direction === "out" && endpoint.type === "bulk") {
            return {
              interfaceNumber: iface.interfaceNumber,
              endpointNumber: endpoint.endpointNumber,
            };
          }
        }
      }
    }
  }
  return null;
}

/**
 * Open and claim the printer, then let it go again: whether printing to it can
 * work at all, found at connect time rather than at the first print. Resolves
 * to null when it can, or the error.
 *
 * Used on Windows only, where the OS's printer driver makes open() fail for
 * printer-class devices; elsewhere connect behaves as it always has.
 */
export async function probeDevice(device: USBDevice): Promise<unknown> {
  const endpoint = findBulkOut(device);
  try {
    if (!device.opened) await device.open();
    if (device.configuration === null) await device.selectConfiguration(1);
    if (endpoint) {
      await device.claimInterface(endpoint.interfaceNumber);
      await device.releaseInterface(endpoint.interfaceNumber);
    }
    return null;
  } catch (err) {
    return err;
  } finally {
    try {
      if (device.opened) await device.close();
    } catch {
      // Best-effort: the probe's answer is already known.
    }
  }
}

/** Chunked so a large label does not fail on a single oversized transfer. */
const CHUNK_BYTES = 16 * 1024;

/**
 * Chrome's "The device was disconnected." (a NotFoundError) on a printer the
 * page still lists: the handle behind this USBDevice is gone, and the page
 * keeps getting the same dead object until the browser reports the printer
 * unplugged or the page reloads. Seen after running the Linux quick test
 * with the tab open, which swaps the printer's driver underneath it.
 */
export function isStaleDevice(err: unknown): boolean {
  const name = err instanceof DOMException || err instanceof Error ? err.name : "";
  const message = err instanceof Error ? err.message : String(err);
  return name === "NotFoundError" || /disconnected/i.test(message);
}

export async function sendToDevice(device: USBDevice, bytes: Uint8Array): Promise<PrintResult> {
  const endpoint = findBulkOut(device);
  if (!endpoint)
    return { ok: false, code: "no_endpoint", message: t("print.transport.noEndpoint") };

  try {
    if (!device.opened) await device.open();
    if (device.configuration === null) await device.selectConfiguration(1);
    await device.claimInterface(endpoint.interfaceNumber);

    for (let offset = 0; offset < bytes.length; offset += CHUNK_BYTES) {
      const chunk = bytes.slice(offset, offset + CHUNK_BYTES);
      const result = await device.transferOut(endpoint.endpointNumber, chunk);
      if (result.status !== "ok") {
        return {
          ok: false,
          code: "transfer_failed",
          message: t("print.transport.transfer", { status: result.status, bytes: offset }),
        };
      }
    }

    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (isStaleDevice(err)) {
      return {
        ok: false,
        reason: "stale-device",
        code: "device_error",
        message: t("print.transport.usbStale"),
      };
    }
    // On Windows this is always the OS's printer driver, and the remedy is
    // not the Linux one below.
    if (isAccessDenied(err) && isWindows()) {
      return {
        ok: false,
        reason: "access-denied",
        code: "access_denied",
        message: windowsUsbBlocked(),
      };
    }
    // The overwhelmingly common failure, and the one with a real remedy.
    if (/access|claim|denied|SecurityError|NetworkError/i.test(message)) {
      return {
        ok: false,
        reason: "access-denied",
        code: "access_denied",
        message: t("print.transport.claimFailed"),
      };
    }
    return { ok: false, code: "device_error", message };
  } finally {
    try {
      await device.releaseInterface(findBulkOut(device)?.interfaceNumber ?? 0);
    } catch {
      // Releasing is best-effort; the print has already been sent.
    }
  }
}

/** Labels in the printer's language, with its saved settings (profile.ts). */
export function encodeForDevice(
  device: USBDevice,
  rasters: readonly MonoRaster[],
  copies: number,
): Uint8Array {
  return encodeLabels(device, rasters, copies);
}

export const webUsbTransport: PrintTransport = {
  id: "webusb",
  label: "Direct to printer (USB)",

  async isAvailable(): Promise<boolean> {
    if (!isWebUsbSupported()) return false;
    return (await getGrantedDevice()) !== null;
  },

  capabilities(): TransportCaps {
    return { dpi: DPI, maxWidthPx: null, usesSystemDialog: false };
  },

  async print(raster: MonoRaster, options: PrintOptions): Promise<PrintResult> {
    const device = await getGrantedDevice();
    if (!device) {
      return { ok: false, code: "no_printer", message: t("print.transport.noPrinter") };
    }

    const bytes = encodeForDevice(device, [raster], options.copies);
    return sendToDevice(device, bytes);
  },

  /*
   * A merge run goes down the wire as one concatenated stream.
   *
   * Each label's encoding is a complete job in every language here (a TSPL
   * header/BITMAP/PRINT sequence, a ZPL ^XA...^XZ format, an ESC/POS receipt
   * ending in its cut), and the printer executes them in order. One transfer
   * is markedly faster than one per label over USB, and it cannot interleave
   * with anything else.
   */
  async printBatch(rasters, options): Promise<PrintResult> {
    const device = await getGrantedDevice();
    if (!device) {
      return { ok: false, code: "no_printer", message: t("print.transport.noPrinter") };
    }

    const bytes = encodeForDevice(device, rasters, options.copies);
    return sendToDevice(device, bytes);
  },
};

registerTransport(webUsbTransport);
