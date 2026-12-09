import { describe, expect, it } from "vite-plus/test";

import {
  DEFAULT_ESCPOS_SETTINGS,
  MAX_BAND_BYTES,
  encodeEscPos,
  printheadDots,
  type EscPosSettings,
} from "./escpos.ts";
import { goldenRaster, unalignedRaster } from "./fixtures/index.ts";
import { resolveGeometry } from "./label.ts";
import { createMonoRaster, getPixel, setPixel, type MonoRaster } from "./raster.ts";
import { DPI } from "./units.ts";

interface Decoded {
  /** One entry per receipt (between ESC @ and its cut or feed). */
  receipts: { raster: MonoRaster; bands: number[]; ending: "cut" | { feed: number } }[];
}

/**
 * Parse an ESC/POS stream the way a printer would, for the commands the
 * encoder may emit, and rebuild each receipt's image. Anything else throws:
 * an unknown byte is exactly what a printer would print as garbage.
 */
function decode(bytes: Uint8Array, dpi = DPI): Decoded {
  const receipts: Decoded["receipts"] = [];
  let width = 0;
  let rows: Uint8Array[] = [];
  let bands: number[] = [];
  let i = 0;
  const finish = (ending: "cut" | { feed: number }) => {
    const rowBytes = width / 8;
    const bits = new Uint8Array(rows.length * rowBytes);
    rows.forEach((row, y) => bits.set(row, y * rowBytes));
    receipts.push({ raster: { widthPx: width, heightPx: rows.length, dpi, bits }, bands, ending });
    rows = [];
    bands = [];
  };
  while (i < bytes.length) {
    const [a, b] = [bytes[i]!, bytes[i + 1]!];
    if (a === 0x1b && b === 0x40) {
      expect(rows.length).toBe(0);
      i += 2;
    } else if (a === 0x1d && b === 0x76 && bytes[i + 2] === 0x30) {
      expect(bytes[i + 3]).toBe(0); // normal density
      const rowBytes = bytes[i + 4]! | (bytes[i + 5]! << 8);
      const height = bytes[i + 6]! | (bytes[i + 7]! << 8);
      if (width && width !== rowBytes * 8) throw new Error("band width changed mid-receipt");
      width = rowBytes * 8;
      i += 8;
      for (let y = 0; y < height; y++, i += rowBytes) rows.push(bytes.slice(i, i + rowBytes));
      if (i > bytes.length) throw new Error("band runs past the end");
      bands.push(rowBytes * height);
    } else if (a === 0x1d && b === 0x56 && bytes[i + 2] === 66) {
      i += 4;
      finish("cut");
    } else if (a === 0x1b && b === 0x64) {
      i += 3;
      finish({ feed: bytes[i - 1]! });
    } else throw new Error(`unexpected byte 0x${a.toString(16)} at ${i}`);
  }
  return { receipts };
}

/** The raster as the receipt printer should see it: `head` dots, centred. */
function expectCentred(sent: MonoRaster, source: MonoRaster, head: number) {
  expect(sent.widthPx).toBe(head);
  expect(sent.heightPx).toBe(source.heightPx);
  const left = Math.floor((source.widthPx - head) / 2);
  for (let y = 0; y < source.heightPx; y++) {
    for (let x = 0; x < head; x++) {
      if (getPixel(sent, x, y) !== getPixel(source, x + left, y)) {
        throw new Error(`pixel (${x}, ${y}) differs`);
      }
    }
  }
}

const settings = (patch: Partial<EscPosSettings> = {}) => ({
  ...DEFAULT_ESCPOS_SETTINGS,
  ...patch,
});

describe("printheadDots", () => {
  it("is 576 dots for 80 mm paper and 384 for 58 mm at 203 DPI", () => {
    expect(printheadDots(80, 203)).toBe(576);
    expect(printheadDots(58, 203)).toBe(384);
  });

  it("stays whole bytes at other resolutions", () => {
    expect(printheadDots(80, 300) % 8).toBe(0);
    expect(printheadDots(58, 300) % 8).toBe(0);
  });
});

describe("encodeEscPos", () => {
  /** An 80 mm receipt as the rasterizer makes it: paper-wide, blank side bands. */
  function receipt80(): MonoRaster {
    const geometry = resolveGeometry(
      { shape: "rect", widthIn: 80 / 25.4, heightIn: 40 / 25.4 },
      "portrait",
    );
    const raster = createMonoRaster(geometry.widthPx, geometry.heightPx, DPI);
    const from = geometry.unprintableXPx;
    const to = geometry.widthPx - geometry.unprintableXPx;
    for (let y = 0; y < geometry.heightPx; y++) {
      setPixel(raster, from, y, true); // first printable column
      setPixel(raster, to - 1, y, true); // last printable column
      if (y % 5 === 0) for (let x = from; x < to; x += 3) setPixel(raster, x, y, true);
    }
    return raster;
  }

  it("starts with ESC @ and ends with a cut", () => {
    const bytes = encodeEscPos(goldenRaster(), DEFAULT_ESCPOS_SETTINGS);
    expect(bytes.slice(0, 2)).toEqual(Uint8Array.from([0x1b, 0x40]));
    expect(bytes.slice(-4)).toEqual(Uint8Array.from([0x1d, 0x56, 66, 0]));
  });

  it("sends exactly the 576-dot printhead of an 80 mm receipt, losing no printable dot", () => {
    const raster = receipt80();
    const { receipts } = decode(encodeEscPos(raster, DEFAULT_ESCPOS_SETTINGS));
    expect(receipts).toHaveLength(1);
    const sent = receipts[0]!.raster;
    expectCentred(sent, raster, 576);
    // Both edge columns of the printable area survive the crop.
    let inked = 0;
    for (let y = 0; y < raster.heightPx; y++)
      for (let x = 0; x < raster.widthPx; x++) {
        if (getPixel(raster, x, y)) inked++;
      }
    let sentInk = 0;
    for (let y = 0; y < sent.heightPx; y++)
      for (let x = 0; x < sent.widthPx; x++) {
        if (getPixel(sent, x, y)) sentInk++;
      }
    expect(sentInk).toBe(inked);
  });

  it("sends 384 dots for 58 mm paper and centres a narrower raster with white", () => {
    const raster = goldenRaster(); // 16 dots wide
    const { receipts } = decode(encodeEscPos(raster, settings({ paperMm: 58 })));
    expectCentred(receipts[0]!.raster, raster, 384);
  });

  it("round-trips the unaligned fixture", () => {
    const raster = unalignedRaster();
    const { receipts } = decode(encodeEscPos(raster, DEFAULT_ESCPOS_SETTINGS));
    expectCentred(receipts[0]!.raster, raster, 576);
  });

  it("sends the image in bands that fit a small printer buffer", () => {
    const raster = createMonoRaster(640, 1000, DPI);
    const { receipts } = decode(encodeEscPos(raster, DEFAULT_ESCPOS_SETTINGS));
    const bands = receipts[0]!.bands;
    expect(bands.length).toBeGreaterThan(1);
    for (const size of bands) expect(size).toBeLessThanOrEqual(MAX_BAND_BYTES);
    expect(bands.reduce((a, b) => a + b, 0)).toBe(72 * 1000);
  });

  it("keeps the receipt as long as the raster: no gap, no fixed length", () => {
    for (const height of [1, 57, 2000]) {
      const { receipts } = decode(
        encodeEscPos(createMonoRaster(576, height, DPI), DEFAULT_ESCPOS_SETTINGS),
      );
      expect(receipts[0]!.raster.heightPx).toBe(height);
    }
  });

  it("feeds to the tear bar instead of cutting when asked", () => {
    const { receipts } = decode(
      encodeEscPos(goldenRaster(), settings({ cut: false, feedLines: 6 })),
    );
    expect(receipts[0]!.ending).toEqual({ feed: 6 });
  });

  it("prints copies as separate, separately cut receipts", () => {
    const { receipts } = decode(encodeEscPos(goldenRaster(), settings({ copies: 3 })));
    expect(receipts).toHaveLength(3);
    for (const r of receipts) expect(r.ending).toBe("cut");
  });
});
