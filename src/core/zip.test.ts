import { describe, expect, it } from "vite-plus/test";

import { crc32 } from "./crc32.ts";
import { buildZip, dosDateTime } from "./zip.ts";

const text = (value: string) => new TextEncoder().encode(value);

interface ParsedEntry {
  name: string;
  data: Uint8Array;
  crc: number;
  time: number;
  date: number;
}

/**
 * An independent reader: finds the end record, walks the central directory,
 * and cross-checks every field against the local header it points at. If the
 * writer and this disagree anywhere, the archive is not one other tools can
 * trust.
 */
function parseZip(zip: Uint8Array): ParsedEntry[] {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const decoder = new TextDecoder();

  const end = zip.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  expect(view.getUint16(end + 20, true)).toBe(0); // no comment, so the record is last
  const count = view.getUint16(end + 10, true);
  expect(view.getUint16(end + 8, true)).toBe(count);
  const centralSize = view.getUint32(end + 12, true);
  const centralOffset = view.getUint32(end + 16, true);
  expect(centralOffset + centralSize).toBe(end);

  const entries: ParsedEntry[] = [];
  let at = centralOffset;
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const time = view.getUint16(at + 12, true);
    const date = view.getUint16(at + 14, true);
    const crc = view.getUint32(at + 16, true);
    const compressed = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true);
    const comment = view.getUint16(at + 32, true);
    const localOffset = view.getUint32(at + 42, true);
    const name = decoder.decode(zip.subarray(at + 46, at + 46 + nameLength));

    expect(flags & 0x0800).toBe(0x0800);
    expect(method).toBe(0);
    expect(compressed).toBe(size);

    // The local header must agree with the central one.
    expect(view.getUint32(localOffset, true)).toBe(0x04034b50);
    expect(view.getUint16(localOffset + 8, true)).toBe(0);
    expect(view.getUint32(localOffset + 14, true)).toBe(crc);
    expect(view.getUint32(localOffset + 18, true)).toBe(size);
    expect(view.getUint32(localOffset + 22, true)).toBe(size);
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtra = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtra;
    expect(decoder.decode(zip.subarray(localOffset + 30, localOffset + 30 + localNameLength))).toBe(
      name,
    );

    const data = zip.slice(dataStart, dataStart + size);
    expect(crc32(data)).toBe(crc);
    entries.push({ name, data, crc, time, date });
    at += 46 + nameLength + extra + comment;
  }
  expect(at).toBe(end);
  return entries;
}

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(text("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
  });
});

describe("buildZip", () => {
  const when = new Date(2026, 11, 6, 14, 30, 58);

  it("writes an archive an independent reader can walk and verify", () => {
    const entries = [
      { name: "ada-lovelace.png", data: text("first file") },
      { name: "grace-hopper.png", data: new Uint8Array([0, 255, 1, 254, 0x50, 0x4b]) },
      { name: "empty.txt", data: new Uint8Array(0) },
    ];
    const parsed = parseZip(buildZip(entries, when));

    expect(parsed.map((e) => e.name)).toEqual(entries.map((e) => e.name));
    parsed.forEach((entry, i) => expect([...entry.data]).toEqual([...entries[i]!.data]));
  });

  it("is a valid empty archive with no entries", () => {
    const zip = buildZip([], when);
    expect(zip.length).toBe(22);
    expect(parseZip(zip)).toEqual([]);
  });

  it("stores UTF-8 names", () => {
    const [entry] = parseZip(buildZip([{ name: "café-№1.png", data: text("x") }], when));
    expect(entry!.name).toBe("café-№1.png");
  });

  it("stamps the given time in MS-DOS format", () => {
    const [entry] = parseZip(buildZip([{ name: "a", data: text("a") }], when));
    expect(entry!.date).toBe(((2026 - 1980) << 9) | (12 << 5) | 6);
    expect(entry!.time).toBe((14 << 11) | (30 << 5) | 29);
    expect(dosDateTime(new Date(1970, 0, 1)).date >> 9).toBe(0); // clamped to 1980
  });

  it("is deterministic for the same input and time", () => {
    const entries = [{ name: "a.png", data: text("abc") }];
    expect([...buildZip(entries, when)]).toEqual([...buildZip(entries, when)]);
  });

  it("refuses names that would escape the extraction folder or collide", () => {
    const data = text("x");
    for (const name of ["", "/etc/passwd", "../up.png", "a/../../b", "a\\b.png"]) {
      expect(() => buildZip([{ name, data }])).toThrow(/unsafe/);
    }
    expect(() =>
      buildZip([
        { name: "a.png", data },
        { name: "a.png", data },
      ]),
    ).toThrow(/duplicate/);
  });

  it("refuses more entries than a plain zip can index", () => {
    const data = new Uint8Array(0);
    const many = Array.from({ length: 0x10000 }, (_, i) => ({ name: `${i}`, data }));
    expect(() => buildZip(many)).toThrow(/entries/);
  });
});
