import { describe, expect, it } from "vite-plus/test";

import { goldenRaster, unalignedRaster } from "./fixtures/index.ts";
import { bytesPerRow, createMonoRaster, getPixel, setPixel, type MonoRaster } from "./raster.ts";
import { DEFAULT_ZPL_SETTINGS, encodeZpl, zplCompressedHex, zplTextBlocks } from "./zpl.ts";
import { DPI } from "./units.ts";

const asText = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

/**
 * Expand ZPL's ASCII-compressed ^GF data back into packed bytes, following the
 * Zebra manual: G-Y repeat 1-19, g-z repeat 20-400 in twenties (summed), ","
 * fills the rest of the row with 0, "!" with 1, ":" repeats the row above.
 */
function decompress(data: string, rowBytes: number, rows: number): Uint8Array {
  const rowHex = rowBytes * 2;
  const out: string[] = [];
  let row = "";
  let count = 0;
  const endRow = () => {
    out.push(row);
    row = "";
  };
  for (const ch of data) {
    if (ch >= "G" && ch <= "Y") count += ch.charCodeAt(0) - 70;
    else if (ch >= "g" && ch <= "z") count += (ch.charCodeAt(0) - 102) * 20;
    else if (ch === ",") {
      row = row.padEnd(rowHex, "0");
      endRow();
    } else if (ch === "!") {
      row = row.padEnd(rowHex, "F");
      endRow();
    } else if (ch === ":") {
      if (row !== "") throw new Error("':' mid-row");
      row = out[out.length - 1]!;
      endRow();
    } else if (/[0-9A-F]/.test(ch)) {
      row += ch.repeat(count || 1);
      count = 0;
      if (row.length > rowHex) throw new Error(`row overflow: ${row.length}`);
      if (row.length === rowHex) endRow();
    } else throw new Error(`unexpected ${JSON.stringify(ch)}`);
  }
  if (row !== "") throw new Error("trailing partial row");
  expect(out.length).toBe(rows);
  const bytes = new Uint8Array(rowBytes * rows);
  const hex = out.join("");
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

/** Decode a whole ZPL job's graphic field back into a raster. */
function decodeGraphic(zpl: string, dpi = DPI): MonoRaster {
  const match = /\^GFA,(\d+),(\d+),(\d+),([^^]*)\^FS/.exec(zpl);
  if (!match) throw new Error("no ^GFA field");
  const [, total, fieldCount, rowBytesText, data] = match;
  const rowBytes = Number(rowBytesText);
  expect(fieldCount).toBe(total);
  const rows = Number(total) / rowBytes;
  const width = Number(/\^PW(\d+)/.exec(zpl)![1]);
  expect(bytesPerRow(width)).toBe(rowBytes);
  return { widthPx: width, heightPx: rows, dpi, bits: decompress(data!, rowBytes, rows) };
}

/** A label-like raster: blank margins, repeated rows, long runs, and noise. */
function labelish(width: number, height: number): MonoRaster {
  const raster = createMonoRaster(width, height, DPI);
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 1;
  for (let y = 10; y < 30; y++) for (let x = 5; x < width - 5; x++) setPixel(raster, x, y, true);
  for (let y = 40; y < height - 10; y++) {
    for (let x = 0; x < width; x++) setPixel(raster, x, y, random() < 0.3);
  }
  return raster;
}

describe("encodeZpl", () => {
  it("frames one label with its size, settings, copies and the graphic", () => {
    const raster = createMonoRaster(406, 203, DPI);
    const text = asText(encodeZpl(raster, DEFAULT_ZPL_SETTINGS));
    expect(text).toBe(
      "~SD15\n^XA\n^PW406\n^LL203\n^LH0,0\n^LS0\n^LT0\n^PON\n^PR4\n" +
        `^FO0,0^GFA,10353,10353,51,,${":".repeat(202)}^FS\n` +
        "^PQ1\n^XZ\n",
    );
  });

  it("keeps MonoRaster's polarity: a set bit is a printed dot", () => {
    // TSPL inverts; ZPL must not, or a blank label burns solid black.
    const raster = createMonoRaster(8, 1, DPI);
    setPixel(raster, 0, 0, true);
    expect(zplCompressedHex(raster)).toBe("8,");
    expect(zplCompressedHex(createMonoRaster(16, 1, DPI))).toBe(",");
  });

  it("round-trips the shared fixtures exactly", () => {
    for (const raster of [goldenRaster(), unalignedRaster()]) {
      const decoded = decodeGraphic(asText(encodeZpl(raster, DEFAULT_ZPL_SETTINGS)));
      expect(decoded.widthPx).toBe(raster.widthPx);
      expect(decoded.bits).toEqual(raster.bits);
    }
  });

  it("round-trips a 4x6 label with noise, long runs and repeated rows", () => {
    const raster = labelish(812, 1218);
    const zpl = asText(encodeZpl(raster, DEFAULT_ZPL_SETTINGS));
    expect(decodeGraphic(zpl).bits).toEqual(raster.bits);
  });

  it("writes runs past 400 with repeated z", () => {
    // A 1000-byte-wide black row is 2000 F digits: zzzzz.
    const raster = createMonoRaster(8000, 1, DPI);
    raster.bits.fill(0xff);
    expect(zplCompressedHex(raster)).toBe("zzzzzF");
    const odd = createMonoRaster(8 * 219, 1, DPI); // 438 hex digits
    odd.bits.fill(0xff);
    expect(zplCompressedHex(odd)).toBe("zgXF"); // 400 + 20 + 18
  });

  it("compresses a typical label well below plain hex", () => {
    const raster = labelish(812, 1218);
    const plainHex = bytesPerRow(812) * 1218 * 2;
    expect(zplCompressedHex(raster).length).toBeLessThan(plainHex);
    // A blank 4x6 collapses to a few hundred characters.
    expect(zplCompressedHex(createMonoRaster(812, 1218, DPI)).length).toBe(1218);
  });

  it("carries darkness, speed, inversion and copies, clamped to what printers accept", () => {
    const text = asText(
      encodeZpl(createMonoRaster(8, 8, DPI), {
        darkness: 99,
        speedIps: 0,
        inverted: true,
        offsetXDots: 13,
        offsetYDots: -500,
        copies: 3,
      }),
    );
    expect(text).toContain("~SD30\n");
    expect(text).toContain("^PR1\n");
    expect(text).toContain("^POI\n");
    expect(text).toContain("^PQ3\n");
    // The offset is in the bitmap; label shift and top are reset, not used.
    expect(text).toContain("^LS0\n^LT0\n");
  });

  it("moves the content inside the bitmap by the offset, in every direction", () => {
    const raster = labelish(406, 203);
    for (const [dx, dy] of [
      [13, 8],
      [-9, -5],
      [3, -150],
      [-200, 40],
    ] as const) {
      const settings = { ...DEFAULT_ZPL_SETTINGS, offsetXDots: dx, offsetYDots: dy };
      const decoded = decodeGraphic(asText(encodeZpl(raster, settings)));
      expect(decoded.widthPx).toBe(406);
      expect(decoded.heightPx).toBe(203);
      for (let y = 0; y < 203; y++) {
        for (let x = 0; x < 406; x++) {
          if (getPixel(decoded, x, y) !== getPixel(raster, x - dx, y - dy)) {
            throw new Error(`offset ${dx},${dy}: pixel ${x},${y} differs`);
          }
        }
      }
    }
  });

  it("offsets in the label's own frame: Flipped sends the same moved bitmap for ^POI to turn", () => {
    // So +X moves the content right as the label reads in both directions,
    // as TSPL's REFERENCE does with DIRECTION 1.
    const raster = labelish(406, 203);
    const offset = { ...DEFAULT_ZPL_SETTINGS, offsetXDots: 13, offsetYDots: -8 };
    const normal = asText(encodeZpl(raster, offset));
    const flipped = asText(encodeZpl(raster, { ...offset, inverted: true }));
    expect(flipped).toBe(normal.replace("^PON\n", "^POI\n"));
  });

  it("pads single-digit darkness to the two digits ~SD expects", () => {
    const text = asText(
      encodeZpl(createMonoRaster(8, 8, DPI), { ...DEFAULT_ZPL_SETTINGS, darkness: 5 }),
    );
    expect(text.startsWith("~SD05\n")).toBe(true);
  });
});

/** Rebuild a raster from zplTextBlocks' output: every ^FO0,y^GFA band, placed at y. */
function decodeBands(zpl: string, dpi = DPI): MonoRaster {
  const width = Number(/\^PW(\d+)/.exec(zpl)![1]);
  const height = Number(/\^LL(\d+)/.exec(zpl)![1]);
  const rowBytes = bytesPerRow(width);
  const bits = new Uint8Array(rowBytes * height);
  let covered = 0;
  for (const match of zpl.matchAll(/\^FO0,(\d+)\^GFA,(\d+),(\d+),(\d+),([^^]*)\^FS/g)) {
    const [, top, total, fieldCount, bandRowBytes, data] = match;
    expect(Number(bandRowBytes)).toBe(rowBytes);
    expect(fieldCount).toBe(total);
    // Line breaks are the only thing besides hex digits, and ZPL ignores them.
    const hex = data!.replace(/[\r\n]/g, "");
    expect(hex).toMatch(/^[0-9A-F]*$/);
    expect(hex.length).toBe(Number(total) * 2);
    const offset = Number(top) * rowBytes;
    for (let i = 0; i < Number(total); i++) {
      bits[offset + i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    covered += Number(total);
  }
  expect(covered).toBe(bits.length);
  return { widthPx: width, heightPx: height, dpi, bits };
}

describe("zplTextBlocks", () => {
  it("round-trips the shared fixtures and a 4x6 label exactly, band by band", () => {
    for (const raster of [goldenRaster(), unalignedRaster(), labelish(812, 1218)]) {
      const zpl = zplTextBlocks(raster, DEFAULT_ZPL_SETTINGS).join("");
      expect(decodeBands(zpl, raster.dpi).bits).toEqual(raster.bits);
    }
  });

  it("uses only printable ASCII and line feeds, so no code page can change it", () => {
    const zpl = zplTextBlocks(labelish(812, 1218), DEFAULT_ZPL_SETTINGS).join("");
    expect(zpl).toMatch(/^[\x20-\x7e\n]*$/);
    // No form feed, and no compression letters a reader could mistake.
    expect(zpl).not.toContain("\f");
  });

  it("keeps every line short", () => {
    const zpl = zplTextBlocks(labelish(812, 1218), DEFAULT_ZPL_SETTINGS, {
      bandRows: 32,
      lineChars: 64,
    }).join("");
    const longest = Math.max(...zpl.split("\n").map((line) => line.length));
    expect(longest).toBeLessThanOrEqual(64);
  });

  it("has the same settings and framing as encodeZpl, only the bitmap differs", () => {
    const raster = labelish(406, 203);
    const settings = {
      ...DEFAULT_ZPL_SETTINGS,
      darkness: 22,
      speedIps: 3,
      inverted: true,
      offsetXDots: 7,
      offsetYDots: -5,
      copies: 3,
    };
    const withoutGraphics = (text: string) => text.replace(/\^FO[^]*?\^FS\n/g, "");
    const usb = asText(encodeZpl(raster, settings));
    const blocks = zplTextBlocks(raster, settings);
    expect(withoutGraphics(blocks.join(""))).toBe(withoutGraphics(usb));
    // Header, one block per 32 rows, footer.
    expect(blocks).toHaveLength(2 + Math.ceil(203 / 32));
    expect(blocks[0]).toMatch(/^~SD22\n\^XA\n/);
    expect(blocks.at(-1)).toBe("^PQ3\n^XZ\n");
  });

  it("puts each band in a block of its own, so a page can break between them", () => {
    const blocks = zplTextBlocks(labelish(406, 100), DEFAULT_ZPL_SETTINGS, {
      bandRows: 40,
      lineChars: 64,
    });
    const bands = blocks.slice(1, -1);
    expect(bands.map((band) => /^\^FO0,(\d+)\^GFA/.exec(band)?.[1])).toEqual(["0", "40", "80"]);
    for (const band of bands) expect(band.endsWith("^FS\n")).toBe(true);
  });
});
