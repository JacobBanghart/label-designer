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
 */

import { bytesPerRow, type MonoRaster } from "./raster.ts";

export interface ZplSettings {
  /** Burn darkness, 0-30, sent as ~SD. Zebra's printers ship near the middle. */
  darkness: number;
  /** Print speed in inches per second, sent as ^PR. Desktop Zebras take 2-6. */
  speedIps: number;
  /** Rotate the whole label 180 degrees (^POI), for stock that feeds upside down. */
  inverted: boolean;
  /**
   * Registration offset in dots: X via label shift (^LS), Y via label top
   * (^LT, which printers limit to +/-120 dots).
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
export function encodeZpl(raster: MonoRaster, settings: ZplSettings): Uint8Array {
  const rowBytes = bytesPerRow(raster.widthPx);
  const total = rowBytes * raster.heightPx;
  const copies = Math.max(1, Math.round(settings.copies));

  const zpl =
    // ~SD is a tilde command, carried out on arrival rather than with the format.
    `~SD${String(clamp(settings.darkness, 0, 30)).padStart(2, "0")}\n` +
    `^XA\n` +
    `^PW${raster.widthPx}\n` +
    `^LL${raster.heightPx}\n` +
    `^LH0,0\n` +
    // ^LS shifts every field left by its value, so a rightward offset is negative.
    `^LS${-Math.round(settings.offsetXDots)}\n` +
    `^LT${clamp(settings.offsetYDots, -120, 120)}\n` +
    `^PO${settings.inverted ? "I" : "N"}\n` +
    `^PR${clamp(settings.speedIps, 1, 14)}\n` +
    `^FO0,0^GFA,${total},${total},${rowBytes},${zplCompressedHex(raster)}^FS\n` +
    `^PQ${copies}\n` +
    `^XZ\n`;

  return new TextEncoder().encode(zpl);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}
