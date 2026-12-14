import { describe, expect, it } from "vite-plus/test";
import { createCanvas, loadImage } from "@napi-rs/canvas";

import { SCHEMA_VERSION, type Element, type LabelDocument } from "../core/document.ts";
import type { CanvasFactory, CanvasLike, ImageDecoder } from "../core/canvas.ts";
import { getPixel } from "../core/raster.ts";
import { DPI } from "../core/units.ts";
import { computeHalftoneMask, Paint, rasterizeDocument } from "../raster/index.ts";
import { clearWhite, hasOpaqueWhite, opaqueWhiteShare } from "./imageWhite.ts";

/** RGBA pixels from [r, g, b, a] tuples. */
function pixels(...rgba: [number, number, number, number][]): Uint8ClampedArray {
  return new Uint8ClampedArray(rgba.flat());
}

describe("finding opaque white", () => {
  it("counts opaque near-white pixels only", () => {
    const data = pixels(
      [255, 255, 255, 255], // white paper
      [248, 250, 246, 255], // near white: a JPEG's "white"
      [255, 255, 255, 0], // already transparent
      [255, 255, 255, 100], // mostly transparent: the rasterizer ignores it
      [200, 200, 200, 255], // light grey: artwork
      [0, 0, 0, 255], // ink
      [255, 255, 0, 255], // yellow: not white
      [244, 255, 255, 255], // just under the cut-off on one channel
    );
    expect(opaqueWhiteShare(data, 8, 1)).toBe(2 / 8);
  });

  it("offers the action only when white is a real share of the image", () => {
    /** `n` pixels, the first `white` of them white and the rest black. */
    const image = (n: number, white: number) =>
      new Uint8ClampedArray(n * 4).map((_, i) => (i % 4 === 3 || i < white * 4 ? 255 : 0));
    expect(hasOpaqueWhite(image(100, 1), 100, 1)).toBe(true); // 1%
    expect(hasOpaqueWhite(image(200, 1), 200, 1)).toBe(false); // 0.5%
    expect(hasOpaqueWhite(new Uint8ClampedArray(0), 0, 0)).toBe(false);
  });

  it("finds nothing to clear in an image that already has a transparent background", () => {
    const data = pixels([255, 255, 255, 0], [0, 0, 0, 255], [0, 0, 0, 0], [30, 30, 30, 255]);
    expect(hasOpaqueWhite(data, 4, 1)).toBe(false);
  });
});

/** A pixel's colour composited on white: what the canvas shows on paper. */
function onWhite(rgba: ArrayLike<number>, i: number): number[] {
  const a = rgba[i + 3]! / 255;
  return [0, 1, 2].map((c) => rgba[i + c]! * a + 255 * (1 - a));
}

describe("clearing white", () => {
  it("makes white transparent, keeps black, and turns grey into see-through ink", () => {
    const out = clearWhite(
      pixels([255, 255, 255, 255], [0, 0, 0, 255], [128, 128, 128, 255], [250, 250, 250, 255]),
    );
    expect(out[3]).toBe(0); // white: gone
    expect(Array.from(out.slice(4, 8))).toEqual([0, 0, 0, 255]); // black: unchanged
    expect(Array.from(out.slice(8, 12))).toEqual([0, 0, 0, 127]); // mid grey: half-transparent black
    expect(out[15]).toBe(5); // near white: almost gone
  });

  it("looks the same over white as before, colours and partial alpha included", () => {
    const data = pixels(
      [255, 0, 0, 255],
      [255, 200, 120, 255],
      [30, 90, 200, 255],
      [240, 240, 240, 255],
      [100, 100, 100, 128],
      [12, 34, 56, 255],
    );
    const out = clearWhite(data);
    for (let i = 0; i < data.length; i += 4) {
      const before = onWhite(data, i);
      onWhite(out, i).forEach((c, k) => expect(Math.abs(c - before[k]!)).toBeLessThan(1.5));
    }
  });

  it("returns a copy and leaves the input alone", () => {
    const data = pixels([255, 255, 255, 255]);
    expect(clearWhite(data)).not.toBe(data);
    expect([...data]).toEqual([255, 255, 255, 255]);
  });

  it("leaves nothing to clear afterwards", () => {
    const data = pixels([255, 255, 255, 255], [0, 0, 0, 255], [250, 250, 250, 255]);
    expect(opaqueWhiteShare(clearWhite(data), 3, 1)).toBe(0);
  });

  it("prints the same ink: only what used to clear stops clearing", () => {
    // A grey ramp, so every threshold and the dither see every level.
    const width = 256;
    const height = 8;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let p = 0; p < width * height; p++) {
      const v = p % width;
      data.set([v, v, v, 255], p * 4);
    }
    const out = clearWhite(data);
    for (const el of [
      { halftone: "threshold" as const, threshold: 128, invert: false },
      { halftone: "threshold" as const, threshold: 60, invert: false },
      { halftone: "dither" as const, threshold: 128, invert: false },
    ]) {
      const before = computeHalftoneMask(data, width, height, el);
      const after = computeHalftoneMask(out, width, height, el);
      let changedInk = 0;
      for (let p = 0; p < before.length; p++) {
        if ((before[p] === Paint.Black) !== (after[p] === Paint.Black)) changedInk++;
      }
      // Rounding can tip a pixel sitting exactly on the cut-off, no more.
      expect(changedInk, el.halftone).toBeLessThanOrEqual(before.length * 0.01);
      expect(after.filter((m) => m === Paint.White).length).toBeLessThan(
        before.filter((m) => m === Paint.White).length,
      );
    }
  });
});

describe("an image imported before transparency was kept", () => {
  const nodeCanvas: CanvasFactory = (width, height) =>
    createCanvas(width, height) as unknown as CanvasLike;
  const nodeDecoder: ImageDecoder = (src) => loadImage(src);

  /** A black dot on an opaque white square: what the old import stored for a logo. */
  function bakedLogo(): { src: string; data: Uint8ClampedArray } {
    const canvas = createCanvas(100, 100);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 100, 100);
    ctx.fillStyle = "#000000";
    // A round dot, so its edge is anti-aliased into greys against the white.
    ctx.beginPath();
    ctx.arc(50, 50, 20, 0, Math.PI * 2);
    ctx.fill();
    return {
      src: canvas.toDataURL("image/png"),
      data: new Uint8ClampedArray(ctx.getImageData(0, 0, 100, 100).data),
    };
  }

  function encode(data: Uint8ClampedArray): string {
    const canvas = createCanvas(100, 100);
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(100, 100);
    image.data.set(data);
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL("image/png");
  }

  function label(src: string): LabelDocument {
    const under: Element = {
      id: "under",
      kind: "rect",
      x: 0,
      y: 0,
      widthPx: 300,
      heightPx: 300,
      rotation: 0,
      strokeWidthPx: 0,
      filled: true,
      cornerRadiusPx: 0,
    };
    const image: Element = {
      id: "logo",
      kind: "image",
      x: 100,
      y: 100,
      widthPx: 100,
      heightPx: 100,
      rotation: 0,
      src,
      halftone: "threshold",
      threshold: 128,
      invert: false,
    };
    return {
      schemaVersion: SCHEMA_VERSION,
      id: "baked",
      name: "baked",
      sizeId: "4x6",
      orientation: "landscape",
      dpi: DPI,
      elements: [under, image],
    };
  }

  const render = (d: LabelDocument) =>
    rasterizeDocument(d, { createCanvas: nodeCanvas, decodeImage: nodeDecoder });

  it("erases the box beneath it, and stops once its white is made transparent", async () => {
    const logo = bakedLogo();
    expect(hasOpaqueWhite(logo.data, 100, 100)).toBe(true);

    const before = await render(label(logo.src));
    expect(getPixel(before, 110, 110)).toBe(false); // the white box clears the ink beneath
    expect(getPixel(before, 150, 150)).toBe(true); // the dot

    const cleared = clearWhite(logo.data);
    expect(hasOpaqueWhite(cleared, 100, 100)).toBe(false);
    const after = await render(label(encode(cleared)));
    expect(getPixel(after, 110, 110)).toBe(true); // the box beneath shows through
    expect(getPixel(after, 190, 190)).toBe(true);
    expect(getPixel(after, 150, 150)).toBe(true); // the dot still prints
    expect(getPixel(after, 250, 250)).toBe(true); // and the box outside the image
    // No white halo where the dot's grey edge met the old white.
    for (let y = 100; y < 200; y++) {
      for (let x = 100; x < 200; x++) expect(getPixel(after, x, y), `${x},${y}`).toBe(true);
    }
  });
});
