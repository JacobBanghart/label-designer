/**
 * ZPL (Zebra Programming Language) encoding.
 *
 * Zebra printers, and the many printers that emulate them, take a label
 * format between ^XA and ^XZ. We send the whole label as one graphic field
 * (^GF) at the origin, the same "one bitmap per label" approach as TSPL, so
 * nothing the printer does with fonts or barcodes can differ from the preview.
 *
 * BIT POLARITY MATCHES MonoRaster: in ^GF a set bit is a printed dot. (TSPL is
 * the inverted one.) Checked by rendering our output through the Labelary ZPL
 * renderer and comparing it pixel for pixel with the raster.
 *
 * The bitmap goes in ZPL's ASCII compression scheme rather than plain hex.
 * Plain hex doubles the payload -- a 4x6 label is ~250 KB of text -- while a
 * label is mostly white and repeats rows, which the scheme collapses: runs of
 * one hex digit become a count letter, a row equal to the one above becomes
 * ":", and a row ending in white becomes ",". It is a bounded, fully specified
 * encoding that needs no dependency. Z64 (base64 of deflate) compresses harder
 * but needs zlib, and the browser's CompressionStream is async, which would
 * make this encoder the only async one.
 *
 * THE REGISTRATION OFFSET IS IN THE BITMAP, not in ^LS/^LT. Those shift the
 * field positions, and a field cannot start left of or above the label's
 * origin: Zebra's ^LS page says to set it to 0 when the print position would
 * fall below 0, and Labelary clamps such a field to 0, so our ^FO0,0 graphic
 * ignored every left or up offset. ^LT is also limited to +/-120 dots, and
 * the ^PO page warns that ^LS and ^LT are "affected differently" by ^POI
 * without saying how. Moving the content inside the bitmap ourselves avoids
 * all three. The offset is in the label's own frame, applied before ^POI
 * turns the label: with Flipped, +X still moves the content to the right as
 * the label reads, the same as TSPL's REFERENCE, whose origin turns with
 * DIRECTION. See docs/direct-usb.md.
 */

import { bytesPerRow, createMonoRaster, getPixel, setPixel, type MonoRaster } from "./raster.ts";

export interface ZplSettings {
  /** Burn darkness, 0-30, sent as ~SD. Zebra's printers ship near the middle. */
  darkness: number;
  /** Print speed in inches per second, sent as ^PR. Desktop Zebras take 2-6. */
  speedIps: number;
  /** Rotate the whole label 180 degrees (^POI), for stock that feeds upside down. */
  inverted: boolean;
  /**
   * Registration offset in dots, in the label's own frame: +X right, +Y down,
   * as the label reads, Flipped or not. Moved inside the bitmap (see above);
   * content pushed past an edge is cut off there, as a printer would.
   */
  offsetXDots: number;
  offsetYDots: number;
  copies: number;
}

export const DEFAULT_ZPL_SETTINGS: ZplSettings = {
  darkness: 15,
  speedIps: 4,
  inverted: false,
  offsetXDots: 0,
  offsetYDots: 0,
  copies: 1,
};

const HEX = "0123456789ABCDEF";

/** The count letters of ZPL's ASCII compression: G-Y are 1-19, g-z are 20-400 in twenties. */
function repeatPrefix(count: number): string {
  let prefix = "";
  let left = count;
  while (left >= 400) {
    prefix += "z";
    left -= 400;
  }
  if (left >= 20) {
    prefix += String.fromCharCode("g".charCodeAt(0) + Math.floor(left / 20) - 1);
    left %= 20;
  }
  if (left > 0) prefix += String.fromCharCode("G".charCodeAt(0) + left - 1);
  return prefix;
}

/** Run-length encode one row of hex digits. A run of one stays a bare digit. */
function compressRun(hex: string): string {
  let out = "";
  let i = 0;
  while (i < hex.length) {
    const digit = hex[i]!;
    let j = i + 1;
    while (j < hex.length && hex[j] === digit) j++;
    const run = j - i;
    out += run === 1 ? digit : repeatPrefix(run) + digit;
    i = j;
  }
  return out;
}

/**
 * The raster as ^GF ASCII-compressed hex. Exported for tests, which decode it
 * back into a raster.
 */
export function zplCompressedHex(raster: MonoRaster): string {
  const rowBytes = bytesPerRow(raster.widthPx);
  let out = "";
  let previous: string | null = null;
  for (let y = 0; y < raster.heightPx; y++) {
    let hex = "";
    for (let i = 0; i < rowBytes; i++) {
      const byte = raster.bits[y * rowBytes + i]!;
      hex += HEX[byte >> 4]! + HEX[byte & 0xf]!;
    }
    if (hex === previous) {
      out += ":";
      continue;
    }
    previous = hex;
    // A row ending in white ends with ",": the printer fills the rest with 0.
    const trimmed = hex.replace(/0+$/, "");
    out += trimmed.length === hex.length ? compressRun(hex) : compressRun(trimmed) + ",";
  }
  return out;
}

/**
 * Build the complete byte stream for one label.
 *
 * Plain ASCII throughout, but returned as bytes to match the other encoders
 * and the transport.
 */
export function encodeZpl(label: MonoRaster, settings: ZplSettings): Uint8Array {
  const raster = offsetRaster(label, settings);
  const rowBytes = bytesPerRow(raster.widthPx);
  const total = rowBytes * raster.heightPx;
  const graphic = `^FO0,0^GFA,${total},${total},${rowBytes},${zplCompressedHex(raster)}^FS\n`;
  return new TextEncoder().encode(zplFormat(raster, settings, graphic));
}

/** One label format around `graphics`: the settings, size and copies. */
function zplFormat(raster: MonoRaster, settings: ZplSettings, graphics: string): string {
  return zplHeader(raster, settings) + graphics + zplFooter(settings);
}

function zplHeader(raster: MonoRaster, settings: ZplSettings): string {
  return (
    // ~SD is a tilde command, carried out on arrival rather than with the format.
    `~SD${String(clamp(settings.darkness, 0, 30)).padStart(2, "0")}\n` +
    `^XA\n` +
    `^PW${raster.widthPx}\n` +
    `^LL${raster.heightPx}\n` +
    `^LH0,0\n` +
    // Zero: the offset is in the bitmap. Sent because the printer keeps both
    // from earlier formats (^LS until power-off, ^LT can be saved), and a
    // leftover shift would move the label on top of ours.
    `^LS0\n` +
    `^LT0\n` +
    `^PO${settings.inverted ? "I" : "N"}\n` +
    `^PR${clamp(settings.speedIps, 1, 14)}\n`
  );
}

function zplFooter(settings: ZplSettings): string {
  const copies = Math.max(1, Math.round(settings.copies));
  return `^PQ${copies}\n^XZ\n`;
}

/** Layout of the plain-text form of a label; see zplTextBlocks. */
export interface ZplTextOptions {
  /** Raster rows per graphic field. Each band is its own ^GF at its own ^FO. */
  bandRows: number;
  /** Hex digits per line of text. */
  lineChars: number;
}

export const DEFAULT_ZPL_TEXT_OPTIONS: ZplTextOptions = { bandRows: 32, lineChars: 64 };

/**
 * One label as ZPL text in blocks that are each safe to put on their own
 * printed page: the header, one block per band of rows, and the footer.
 * Joined, they are a complete label, the same as encodeZpl's but for how the
 * bitmap is written.
 *
 * For printing through a text-only print queue (Windows' "Generic / Text
 * Only" driver), where the page's TEXT is what reaches the printer. That path
 * adds things on its way: CR LF wherever the text starts a new line on the
 * page, and the driver may add a form feed between pages. So the bitmap is:
 *
 * - plain uppercase hex, never the ASCII compression: nothing but 0-9 and A-F
 *   in the data, which every Windows code page passes through unchanged;
 * - broken into lines of `lineChars`, since ZPL ignores CR and LF;
 * - cut into bands of `bandRows`, each a separate ^FO/^GF field, so the page
 *   can break between fields instead of inside a bitmap's data, where a form
 *   feed would corrupt it.
 */
export function zplTextBlocks(
  label: MonoRaster,
  settings: ZplSettings,
  options: ZplTextOptions = DEFAULT_ZPL_TEXT_OPTIONS,
): string[] {
  const raster = offsetRaster(label, settings);
  const rowBytes = bytesPerRow(raster.widthPx);
  const bandRows = Math.max(1, Math.floor(options.bandRows));
  const lineChars = Math.max(2, Math.floor(options.lineChars / 2) * 2);
  const bands: string[] = [];
  for (let top = 0; top < raster.heightPx; top += bandRows) {
    const rows = Math.min(bandRows, raster.heightPx - top);
    const total = rowBytes * rows;
    let hex = "";
    for (let i = top * rowBytes; i < (top + rows) * rowBytes; i++) {
      const byte = raster.bits[i]!;
      hex += HEX[byte >> 4]! + HEX[byte & 0xf]!;
    }
    const lines: string[] = [];
    for (let i = 0; i < hex.length; i += lineChars) lines.push(hex.slice(i, i + lineChars));
    bands.push(`^FO0,${top}^GFA,${total},${total},${rowBytes},\n${lines.join("\n")}\n^FS\n`);
  }
  return [zplHeader(raster, settings), ...bands, zplFooter(settings)];
}

/**
 * The label with its content moved by the registration offset, the same size:
 * what lands past an edge is cut off, and what it uncovers is white.
 */
function offsetRaster(raster: MonoRaster, settings: ZplSettings): MonoRaster {
  const dx = Math.round(settings.offsetXDots);
  const dy = Math.round(settings.offsetYDots);
  if (dx === 0 && dy === 0) return raster;
  const out = createMonoRaster(raster.widthPx, raster.heightPx, raster.dpi);
  for (let y = Math.max(0, dy); y < Math.min(raster.heightPx, raster.heightPx + dy); y++) {
    for (let x = Math.max(0, dx); x < Math.min(raster.widthPx, raster.widthPx + dx); x++) {
      if (getPixel(raster, x - dx, y - dy)) setPixel(out, x, y, true);
    }
  }
  return out;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}
