/**
 * Minimal zip writer: STORE only, no compression, no zip64.
 *
 * Lives in core for the same reason as the PNG encoder: a bounded,
 * well-specified format is smaller to write than to depend on. It exists for
 * exporting a merge run as one PNG per record. Those PNGs are already deflated,
 * so compressing them again would cost time and save almost nothing, which is
 * why STORE is the only method.
 *
 * Format reference: PKWARE APPNOTE.TXT, sections 4.3.7 (local file header),
 * 4.3.12 (central directory header) and 4.3.16 (end of central directory).
 *
 * Bounded deliberately: without zip64 an archive holds at most 65,535 entries
 * and 4 GiB, and anything past either limit throws rather than writing a file
 * that unzip tools would misread.
 */

import { crc32 } from "./crc32.ts";

export interface ZipEntry {
  /** Path inside the archive, forward slashes, no leading slash. */
  name: string;
  data: Uint8Array;
}

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_OF_CENTRAL_DIR = 0x06054b50;

const LOCAL_HEADER_SIZE = 30;
const CENTRAL_HEADER_SIZE = 46;
const END_SIZE = 22;

/** Version 1.0: enough for STORE with no extensions. */
const VERSION_NEEDED = 10;
/** Made by: MS-DOS attributes (high byte 0), spec version 2.0. */
const VERSION_MADE_BY = 20;
/** General purpose bit 11: file names are UTF-8. */
const FLAG_UTF8 = 0x0800;
const METHOD_STORE = 0;

const MAX_ENTRIES = 0xffff;
const MAX_U32 = 0xffffffff;

/** MS-DOS date and time, the only timestamp a plain zip header carries. */
export function dosDateTime(date: Date): { time: number; date: number } {
  const year = Math.min(2107, Math.max(1980, date.getFullYear()));
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

function checkName(name: string): void {
  if (
    name === "" ||
    name.startsWith("/") ||
    name.includes("\\") ||
    name.split("/").some((part) => part === "..")
  ) {
    throw new Error(`zip: unsafe entry name: ${JSON.stringify(name)}`);
  }
}

/**
 * Build a zip archive holding `entries`, uncompressed.
 *
 * `modified` stamps every entry; it defaults to now and is a parameter so tests
 * produce identical bytes on every run.
 */
export function buildZip(entries: readonly ZipEntry[], modified: Date = new Date()): Uint8Array {
  if (entries.length > MAX_ENTRIES) {
    throw new Error(`zip: ${entries.length} entries is more than ${MAX_ENTRIES}`);
  }

  const encoder = new TextEncoder();
  const stamp = dosDateTime(modified);
  const seen = new Set<string>();

  const prepared = entries.map((entry) => {
    checkName(entry.name);
    if (seen.has(entry.name)) throw new Error(`zip: duplicate entry name: ${entry.name}`);
    seen.add(entry.name);
    const name = encoder.encode(entry.name);
    if (name.length > 0xffff) throw new Error(`zip: entry name too long: ${entry.name}`);
    return { name, data: entry.data, crc: crc32(entry.data) };
  });

  const localSize = prepared.reduce(
    (sum, e) => sum + LOCAL_HEADER_SIZE + e.name.length + e.data.length,
    0,
  );
  const centralSize = prepared.reduce((sum, e) => sum + CENTRAL_HEADER_SIZE + e.name.length, 0);
  const total = localSize + centralSize + END_SIZE;
  if (localSize + centralSize > MAX_U32) {
    throw new Error("zip: archive would exceed 4 GiB, which needs zip64");
  }

  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  let at = 0;
  const u16 = (value: number) => {
    view.setUint16(at, value, true);
    at += 2;
  };
  const u32 = (value: number) => {
    view.setUint32(at, value >>> 0, true);
    at += 4;
  };
  const bytes = (value: Uint8Array) => {
    out.set(value, at);
    at += value.length;
  };

  const offsets: number[] = [];
  for (const e of prepared) {
    offsets.push(at);
    u32(LOCAL_HEADER);
    u16(VERSION_NEEDED);
    u16(FLAG_UTF8);
    u16(METHOD_STORE);
    u16(stamp.time);
    u16(stamp.date);
    u32(e.crc);
    u32(e.data.length); // compressed size: STORE, so the same
    u32(e.data.length);
    u16(e.name.length);
    u16(0); // extra field length
    bytes(e.name);
    bytes(e.data);
  }

  const centralOffset = at;
  prepared.forEach((e, i) => {
    u32(CENTRAL_HEADER);
    u16(VERSION_MADE_BY);
    u16(VERSION_NEEDED);
    u16(FLAG_UTF8);
    u16(METHOD_STORE);
    u16(stamp.time);
    u16(stamp.date);
    u32(e.crc);
    u32(e.data.length);
    u32(e.data.length);
    u16(e.name.length);
    u16(0); // extra field length
    u16(0); // comment length
    u16(0); // disk number start
    u16(0); // internal attributes
    u32(0); // external attributes
    u32(offsets[i]!);
    bytes(e.name);
  });

  u32(END_OF_CENTRAL_DIR);
  u16(0); // this disk
  u16(0); // disk holding the central directory
  u16(prepared.length);
  u16(prepared.length);
  u32(centralSize);
  u32(centralOffset);
  u16(0); // comment length

  return out;
}
