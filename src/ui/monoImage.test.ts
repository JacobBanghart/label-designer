import { describe, expect, it } from "vite-plus/test";

import { createMonoRaster, setPixel } from "../core/raster.ts";
import { downscaleMono, monoToImage } from "./monoImage.ts";

/** Grey value (R channel) of the output pixel at x, y. */
function grey(image: { width: number; data: Uint8ClampedArray }, x: number, y: number): number {
  return image.data[(y * image.width + x) * 4]!;
}

describe("monoToImage", () => {
  it("draws burned dots black and the rest white, at 1:1", () => {
    const raster = createMonoRaster(3, 2, 203);
    setPixel(raster, 1, 0, true);
    const image = monoToImage(raster);
    expect([image.width, image.height]).toEqual([3, 2]);
    expect(grey(image, 0, 0)).toBe(255);
    expect(grey(image, 1, 0)).toBe(0);
    expect(image.data[3]).toBe(255);
  });
});

describe("downscaleMono", () => {
  it("averages each block of dots into a grey", () => {
    // 4x4 -> 2x2; the top-left block has 2 of its 4 dots burned.
    const raster = createMonoRaster(4, 4, 203);
    setPixel(raster, 0, 0, true);
    setPixel(raster, 1, 1, true);
    const image = downscaleMono(raster, 2, 2);
    expect([image.width, image.height]).toEqual([2, 2]);
    expect(grey(image, 0, 0)).toBe(128);
    expect(grey(image, 1, 0)).toBe(255);
    expect(grey(image, 1, 1)).toBe(255);
  });

  /*
   * The reason this exists. Nearest-neighbour at a 2x reduction samples every
   * other column, so a one-dot vertical stroke on an odd column disappears
   * completely from the thumbnail. Averaging keeps it as a visible grey line.
   */
  it("keeps a one-dot stroke that nearest-neighbour sampling would drop", () => {
    const raster = createMonoRaster(8, 8, 203);
    for (let y = 0; y < 8; y++) setPixel(raster, 3, y, true);
    const image = downscaleMono(raster, 4, 4);
    for (let y = 0; y < 4; y++) {
      expect(grey(image, 1, y)).toBeLessThan(200);
      expect(grey(image, 0, y)).toBe(255);
    }
  });

  it("handles a factor that is not a whole number without losing ink", () => {
    const raster = createMonoRaster(5, 5, 203);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) setPixel(raster, x, y, true);
    const image = downscaleMono(raster, 2, 2);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) expect(grey(image, x, y)).toBe(0);
  });

  it("returns the raster at 1:1 when asked for its own size or larger", () => {
    const raster = createMonoRaster(6, 3, 203);
    setPixel(raster, 5, 2, true);
    const image = downscaleMono(raster, 12, 6);
    expect([image.width, image.height]).toEqual([6, 3]);
    expect(grey(image, 5, 2)).toBe(0);
  });
});
