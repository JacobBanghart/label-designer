/**
 * ESC/POS encoding, for receipt printers.
 *
 * Epson's command set, which nearly every receipt printer speaks -- including
 * the countless unbranded 58 mm and 80 mm ones. We send the label as raster
 * graphics (GS v 0), the one image command they all share, so the receipt
 * prints exactly as previewed.
 *
 * Three things differ from label printers:
 *
 * - The printhead is narrower than the paper. An 80 mm roll prints 72 mm (576
 *   dots at 203 DPI) and a 58 mm roll 48 mm (384 dots), centred. The raster
 *   covers the whole paper with blank side bands (RECEIPT_ROLLS), so we send
 *   only the centre, exactly the printhead wide: a row any wider wraps or is
 *   dropped by the printer.
 * - The paper is continuous. There is no gap to find; the receipt is as long
 *   as the raster, then the printer feeds and cuts.
 * - Cheap printers have small receive buffers, so the image goes in bands of a
 *   few kilobytes rather than as one command.
 *
 * BIT POLARITY MATCHES MonoRaster: in GS v 0 a set bit is a printed dot.
 */

import { RECEIPT_ROLLS } from "./label.ts";
import { bytesPerRow, type MonoRaster } from "./raster.ts";

const MM_PER_INCH = 25.4;

/** Paper roll width in millimetres; it decides the printhead width. */
export type ReceiptPaperMm = 80 | 58;

export interface EscPosSettings {
  paperMm: ReceiptPaperMm;
  /** Cut the paper after each receipt (GS V). Printers without a cutter ignore it. */
  cut: boolean;
  /** Lines to feed after the receipt when not cutting, to clear the tear bar. */
  feedLines: number;
  copies: number;
}

export const DEFAULT_ESCPOS_SETTINGS: EscPosSettings = {
  paperMm: 80,
  cut: true,
  feedLines: 4,
  copies: 1,
};

/**
 * Largest raster band sent as one command. 4 KB fits the receive buffer of
 * the cheapest printers; 80 mm paper gets 56 rows a band, 58 mm 85.
 */
export const MAX_BAND_BYTES = 4096;

const ESC = 0x1b;
const GS = 0x1d;

/**
 * Printhead width in dots for a roll at a DPI: the printable width rounded up
 * to whole bytes. 576 dots for 80 mm and 384 for 58 mm at 203 DPI.
 */
export function printheadDots(paperMm: ReceiptPaperMm, dpi: number): number {
  const roll = RECEIPT_ROLLS.find((r) => r.widthMm === paperMm);
  const printableMm = roll ? roll.printableMm : paperMm;
  return Math.ceil(((printableMm / MM_PER_INCH) * dpi) / 8) * 8;
}

/**
 * The printhead's slice of the raster: `headDots` wide, centred on the
 * raster's centre. A narrower raster is padded with white each side; a wider
 * one loses its edges, which on receipt stock are the bands that never print.
 * Returned packed, MSB first, exactly headDots / 8 bytes per row.
 */
export function cropToHead(raster: MonoRaster, headDots: number): Uint8Array {
  const srcRow = bytesPerRow(raster.widthPx);
  const dstRow = headDots / 8;
  const out = new Uint8Array(dstRow * raster.heightPx);
  // Raster column shown at printhead dot 0. Negative pads, positive crops.
  const left = Math.floor((raster.widthPx - headDots) / 2);
  for (let y = 0; y < raster.heightPx; y++) {
    for (let x = 0; x < headDots; x++) {
      const sx = x + left;
      if (sx < 0 || sx >= raster.widthPx) continue;
      if (raster.bits[y * srcRow + (sx >> 3)]! & (0x80 >> (sx & 7))) {
        out[y * dstRow + (x >> 3)]! |= 0x80 >> (x & 7);
      }
    }
  }
  return out;
}

/** Build the complete byte stream for one receipt, all copies included. */
export function encodeEscPos(raster: MonoRaster, settings: EscPosSettings): Uint8Array {
  const headDots = printheadDots(settings.paperMm, raster.dpi);
  const rowBytes = headDots / 8;
  const image = cropToHead(raster, headDots);
  const bandRows = Math.max(1, Math.floor(MAX_BAND_BYTES / rowBytes));
  const copies = Math.max(1, Math.round(settings.copies));

  const receipt: number[] = [];
  // ESC @ resets the printer, clearing margins and modes left by anything else.
  receipt.push(ESC, 0x40);
  for (let y = 0; y < raster.heightPx; y += bandRows) {
    const rows = Math.min(bandRows, raster.heightPx - y);
    // GS v 0 m xL xH yL yH: normal density, width in bytes, height in dots.
    receipt.push(GS, 0x76, 0x30, 0, rowBytes & 0xff, rowBytes >> 8, rows & 0xff, rows >> 8);
    for (const byte of image.subarray(y * rowBytes, (y + rows) * rowBytes)) receipt.push(byte);
  }
  if (settings.cut) {
    // GS V 66 0: feed to the cutter, then cut (partial where the printer can).
    receipt.push(GS, 0x56, 66, 0);
  } else {
    // ESC d n: feed n lines so the end of the receipt clears the tear bar.
    receipt.push(ESC, 0x64, clamp(settings.feedLines, 0, 255));
  }

  const one = Uint8Array.from(receipt);
  const out = new Uint8Array(one.length * copies);
  for (let i = 0; i < copies; i++) out.set(one, i * one.length);
  return out;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}
