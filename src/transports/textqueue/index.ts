/**
 * ZPL through a Windows "Generic / Text Only" print queue. Opt-in, and NOT
 * YET TESTED ON A PRINTER.
 *
 * On Windows the browser cannot open a USB printer directly (see
 * ../webusb/windows.ts), but Windows ships a driver that passes text straight
 * through: "Generic / Text Only". A second print queue with that driver, on
 * the same USB port as the Zebra's normal queue, hands the printer whatever
 * text it is given. And Chromium, printing to a text-only driver, sends the
 * page's TEXT rather than a picture of it (PDFium's CTextOnlyPrinterDriver;
 * docs/windows.md has the details and sources).
 *
 * So this prints a page whose text is the label's ZPL, and the user picks
 * that queue in the dialog. ZPL survives the trip because the text path only
 * adds things ZPL can ignore or that land where they cannot hurt:
 *
 * - CR LF wherever the text starts a new line on the page: ZPL ignores both.
 * - A form feed the driver may send at each page end: the text comes in
 *   blocks that never break across a page (zplTextBlocks), so a page can only
 *   end between two complete fields, never inside bitmap data.
 * - The driver's code page: the text is plain ASCII, digits and capitals.
 *
 * ZPL only. TSPL's and ESC/POS's bitmaps are binary, which a text path cannot
 * carry. Images on this page are dropped by a text-only driver; there are none.
 */

import type { MonoRaster } from "../../core/raster.ts";
import {
  registerTransport,
  type PrintOptions,
  type PrintResult,
  type PrintTransport,
  type TransportCaps,
} from "../../core/transport.ts";
import { DPI } from "../../core/units.ts";
import { t } from "../../i18n/index.ts";
import { zplTextBlocks, type ZplSettings, type ZplTextOptions } from "../../core/zpl.ts";
import { printInFrame } from "../printFrame.ts";
import { loadProfile, type DeviceIdentity } from "../webusb/profile.ts";

/** The text queue's printer, for its saved ZPL settings (profile.ts). */
export const TEXT_QUEUE_PRINTER: DeviceIdentity = { port: "text-queue" };

const ENABLED_KEY = "label-designer:text-queue";

/** Whether Print goes through the text queue. Off until the user turns it on. */
export function isTextQueueEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) === "on";
  } catch {
    return false;
  }
}

export function setTextQueueEnabled(on: boolean): void {
  try {
    if (on) localStorage.setItem(ENABLED_KEY, "on");
    else localStorage.removeItem(ENABLED_KEY);
  } catch {
    // Not remembered: it stays off on the next visit.
  }
}

/**
 * Lines as long as fit across a Letter or A4 page at the page's text size
 * (6px monospace is about 3.6px a character, and the printable width about
 * 720px), so the label runs to as few pages as it can: a 4x6 label's ~250 KB
 * of hex is about ten Letter pages. A longer line would only wrap.
 */
export const TEXT_QUEUE_LAYOUT: ZplTextOptions = { bandRows: 32, lineChars: 192 };

/** Every label's ZPL blocks, in order, with the text queue printer's settings. */
export function textQueueBlocks(
  rasters: readonly MonoRaster[],
  settings: ZplSettings,
  copies: number,
): string[] {
  return rasters.flatMap((raster) =>
    zplTextBlocks(raster, { ...settings, copies }, TEXT_QUEUE_LAYOUT),
  );
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * The print page: each block of ZPL in a box the page may not break inside.
 *
 * Small monospace text, so a 4x6 label's ~250 KB of hex runs to a few pages
 * rather than dozens (TEXT_QUEUE_LAYOUT); the size does not reach the
 * printer, only the characters do. Lines wrap anywhere rather than run off the page, where they
 * would be cut and lost; a wrap only adds a CR LF, which ZPL ignores.
 */
export function textQueuePageHtml(blocks: readonly string[]): string {
  const body = blocks.map((block) => `<pre>${escapeHtml(block.trimEnd())}</pre>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title></title><style>
    @page { margin: 0.25in; }
    html, body { margin: 0; padding: 0; background: #fff; color: #000; }
    pre {
      margin: 0;
      font: 6px/1 monospace;
      white-space: pre-wrap;
      word-break: break-all;
      break-inside: avoid;
      page-break-inside: avoid;
    }
  </style></head><body>${body}</body></html>`;
}

async function printText(rasters: readonly MonoRaster[], copies: number): Promise<PrintResult> {
  if (rasters.length === 0) {
    return { ok: false, code: "nothing_to_print", message: t("print.plan.nothing") };
  }
  const { zpl } = loadProfile(TEXT_QUEUE_PRINTER);
  const html = textQueuePageHtml(textQueueBlocks(rasters, zpl, copies));
  return printInFrame(html, { isReady: (doc) => doc.querySelector("pre") !== null });
}

export const textQueueTransport: PrintTransport = {
  id: "zpl-text",
  label: "ZPL through a Windows text-only queue",

  isAvailable(): Promise<boolean> {
    return Promise.resolve(isTextQueueEnabled());
  },

  capabilities(): TransportCaps {
    return { dpi: DPI, maxWidthPx: null, usesSystemDialog: true };
  },

  print(raster: MonoRaster, options: PrintOptions): Promise<PrintResult> {
    return printText([raster], options.copies);
  },

  // One dialog for a whole merge run: every label's ZPL on one document.
  printBatch(rasters, options): Promise<PrintResult> {
    return printText(rasters, options.copies);
  },
};

registerTransport(textQueueTransport);
