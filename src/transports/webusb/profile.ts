/**
 * Which command language a USB printer speaks, and its settings in each.
 *
 * Remembered per printer, not per browser: someone with a label printer and a
 * receipt printer switches between them, and each keeps its own language and
 * calibration. A printer is told apart by its vendor, product and serial
 * number.
 *
 * Until the user picks a language, one is suggested: from the vendor id
 * (Zebra speaks ZPL; the receipt-printer makers ESC/POS), then from the stock
 * (a label as wide as a receipt roll suggests a receipt printer), and TSPL
 * otherwise, since that covers the label printers this started with.
 */

import { DEFAULT_ESCPOS_SETTINGS, encodeEscPos, type EscPosSettings } from "../../core/escpos.ts";
import { RECEIPT_ROLLS } from "../../core/label.ts";
import type { MonoRaster } from "../../core/raster.ts";
import { DEFAULT_TSPL_SETTINGS, encodeTspl, type TsplSettings } from "../../core/tspl.ts";
import { DEFAULT_ZPL_SETTINGS, encodeZpl, type ZplSettings } from "../../core/zpl.ts";
import { t } from "../../i18n/index.ts";

export type PrinterLanguage = "tspl" | "zpl" | "escpos";

export const PRINTER_LANGUAGES: readonly { id: PrinterLanguage; label: string }[] = [
  { id: "tspl", label: "TSPL" },
  { id: "zpl", label: "ZPL" },
  { id: "escpos", label: "ESC/POS" },
];

export interface PrinterProfile {
  /** The language the user picked, or undefined to go by the suggestion. */
  language?: PrinterLanguage;
  tspl: TsplSettings;
  zpl: ZplSettings;
  escpos: EscPosSettings;
}

/**
 * What identifies a printer; all optional, as fakes lack them. A USB printer
 * gives the fields of its USBDevice. A printer on a serial port (serial.ts)
 * gives the USB ids of the port's adapter where it has them, and is marked
 * `port: "serial"` so its settings are kept apart from any USB printer's. The
 * ZPL printer behind a Windows text-only queue (../textqueue) is the one
 * `port: "text-queue"`.
 */
export type DeviceIdentity = Partial<Pick<USBDevice, "vendorId" | "productId" | "serialNumber">> & {
  port?: "serial" | "text-queue";
  /** A Bluetooth serial port's service class, which tells such ports apart. */
  bluetoothService?: string;
};

const ZEBRA = 0x0a5f;

/**
 * Receipt-printer makers whose printers speak ESC/POS out of the box. Star is
 * left out: its printers default to Star's own command modes.
 *
 * Also offered in the USB chooser by vendor, not only by printer class: in
 * their default "vendor" USB mode, Epson TM printers present a vendor-specific
 * interface, which a printer-class filter would hide.
 */
export const RECEIPT_MAKERS = [
  0x04b8, // Epson
  0x1504, // Bixolon
  0x1d90, // Citizen
  0x0dd4, // Custom
];

/**
 * Vendors whose USB printers are receipt printers speaking ESC/POS. 0x0416
 * and 0x0fe6 are the chip vendors behind most unbranded "POS-58" and "POS-80"
 * printers; only a suggestion, since other gadgets use those chips too.
 */
const RECEIPT_VENDORS = new Set([
  ...RECEIPT_MAKERS,
  0x0416, // Winbond (unbranded POS-58)
  0x0fe6, // ICS Advent (unbranded POS-80)
]);

/** Whether a label this wide (across the printhead) is a receipt roll. */
export function isReceiptWidth(widthPx: number, dpi: number): boolean {
  const widthMm = (widthPx / dpi) * 25.4;
  // Within a dot of the roll: rounding to whole dots is all that may differ.
  return RECEIPT_ROLLS.some((roll) => Math.abs(roll.widthMm - widthMm) <= 25.4 / dpi);
}

/** The language to use until the user picks one. */
export function suggestLanguage(
  device: DeviceIdentity | null,
  receiptStock: boolean,
): PrinterLanguage {
  if (device?.vendorId === ZEBRA) return "zpl";
  if (device?.vendorId !== undefined && RECEIPT_VENDORS.has(device.vendorId)) return "escpos";
  return receiptStock ? "escpos" : "tspl";
}

/** Why the suggestion is what it is, in words for the settings panel. */
export function suggestionReason(device: DeviceIdentity | null, receiptStock: boolean): string {
  if (device?.vendorId === ZEBRA) return t("print.suggest.zebra");
  if (device?.vendorId !== undefined && RECEIPT_VENDORS.has(device.vendorId)) {
    return t("print.suggest.receiptMaker");
  }
  return receiptStock ? t("print.suggest.receiptPaper") : t("print.suggest.tspl");
}

/** The language a printer is used in: the user's pick, or the suggestion. */
export function effectiveLanguage(
  profile: PrinterProfile,
  device: DeviceIdentity | null,
  receiptStock: boolean,
): PrinterLanguage {
  return profile.language ?? suggestLanguage(device, receiptStock);
}

/* ------------------------------------------------------------------------- */
/* Storage                                                                    */
/* ------------------------------------------------------------------------- */

const PROFILE_PREFIX = "label-designer:printer:";
/** Where TSPL settings lived before they were per printer. */
const LEGACY_TSPL_KEY = "label-designer:tspl";

function hex4(value: number | undefined): string {
  return value === undefined ? "????" : value.toString(16).padStart(4, "0");
}

/** The storage key for a printer: vendor, product and serial number. */
export function profileKey(device: DeviceIdentity | null): string {
  if (!device) return `${PROFILE_PREFIX}none`;
  if (device.port === "text-queue") return `${PROFILE_PREFIX}text-queue`;
  if (device.port === "serial") {
    return `${PROFILE_PREFIX}serial:${hex4(device.vendorId)}:${hex4(device.productId)}:${device.bluetoothService ?? ""}`;
  }
  return `${PROFILE_PREFIX}${hex4(device.vendorId)}:${hex4(device.productId)}:${device.serialNumber ?? ""}`;
}

function read<T>(key: string): Partial<T> | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Partial<T>) : null;
  } catch {
    return null;
  }
}

function isLanguage(value: unknown): value is PrinterLanguage {
  return PRINTER_LANGUAGES.some((l) => l.id === value);
}

/**
 * The printer's saved profile, filled out with defaults. A printer with no
 * profile yet starts from the TSPL settings saved before profiles existed, so
 * an existing calibration is not lost.
 */
export function loadProfile(device: DeviceIdentity | null): PrinterProfile {
  const saved = read<PrinterProfile>(profileKey(device));
  const legacy = saved ? null : read<TsplSettings>(LEGACY_TSPL_KEY);
  return {
    language: isLanguage(saved?.language) ? saved.language : undefined,
    tspl: { ...DEFAULT_TSPL_SETTINGS, ...legacy, ...saved?.tspl },
    zpl: { ...DEFAULT_ZPL_SETTINGS, ...saved?.zpl },
    escpos: { ...DEFAULT_ESCPOS_SETTINGS, ...saved?.escpos },
  };
}

export function saveProfile(device: DeviceIdentity | null, profile: PrinterProfile): void {
  try {
    localStorage.setItem(profileKey(device), JSON.stringify(profile));
  } catch {
    // A lost preference is not worth interrupting a print for.
  }
}

/* ------------------------------------------------------------------------- */
/* Encoding                                                                   */
/* ------------------------------------------------------------------------- */

/**
 * One label in the printer's language. Labels in a batch are simply
 * concatenated: each encoding is a complete, self-contained job.
 */
export function encodeFor(
  language: PrinterLanguage,
  profile: PrinterProfile,
  raster: MonoRaster,
  copies: number,
): Uint8Array {
  switch (language) {
    case "zpl":
      return encodeZpl(raster, { ...profile.zpl, copies });
    case "escpos":
      return encodeEscPos(raster, { ...profile.escpos, copies });
    case "tspl":
      return encodeTspl(raster, { ...profile.tspl, copies });
  }
}

/**
 * Labels in a printer's language, with its saved settings, concatenated: the
 * bytes for one print, whichever way they reach the printer (USB or serial).
 *
 * Until a language is picked, the suggestion uses the label's width to tell
 * receipt paper from labels -- the same test the Printer tab applies to the
 * open document, so the tab shows the language Print will use.
 */
export function encodeLabels(
  device: DeviceIdentity | null,
  rasters: readonly MonoRaster[],
  copies: number,
): Uint8Array {
  const profile = loadProfile(device);
  const chunks = rasters.map((raster) => {
    const language = effectiveLanguage(profile, device, isReceiptWidth(raster.widthPx, raster.dpi));
    return encodeFor(language, profile, raster, copies);
  });
  const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}
