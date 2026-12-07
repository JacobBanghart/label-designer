/**
 * Turning a MonoRaster into something a screen can show.
 *
 * Display only. The raster itself comes from the rasterizer, which stays the
 * single source of truth for what prints; nothing here decides a pixel's
 * colour, only how a block of already-decided pixels looks at a smaller size.
 *
 * Why area averaging: drawing a 406-dot-wide label into a 220 px thumbnail with
 * nearest-neighbour keeps roughly every other dot and drops the rest, so the
 * one-dot strokes of small text vanish or break up and the preview looks worse
 * than the print will. Averaging each block of dots into a grey keeps every
 * stroke visible, at the honest cost of showing it soft rather than sharp.
 */

import { getPixel, type MonoRaster } from "../core/raster.ts";

/** RGBA pixels for a canvas, plus their size. */
export interface MonoImage {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
}

/** The raster at 1:1, black and white. */
export function monoToImage(raster: MonoRaster): MonoImage {
  const { widthPx: width, heightPx: height } = raster;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const value = getPixel(raster, x, y) ? 0 : 255;
      const i = (y * width + x) * 4;
      data[i] = value;
      data[i + 1] = value;
      data[i + 2] = value;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

/** For each output index, the source indices it covers and by how much. */
interface Span {
  start: number;
  weights: number[];
}

function spans(sourceLength: number, outputLength: number): Span[] {
  const ratio = sourceLength / outputLength;
  const result: Span[] = [];
  for (let i = 0; i < outputLength; i++) {
    const from = i * ratio;
    const to = Math.min(sourceLength, (i + 1) * ratio);
    const start = Math.floor(from);
    const weights: number[] = [];
    for (let j = start; j < to; j++) {
      weights.push((Math.min(to, j + 1) - Math.max(from, j)) / ratio);
    }
    result.push({ start, weights });
  }
  return result;
}

/**
 * The raster shrunk to `width` x `height` by area averaging: each output pixel
 * is the fraction of the source dots under it that burn, shown as grey.
 *
 * Asking for the raster's own size or larger returns it at 1:1; enlarging is
 * the display's job (nearest-neighbour, so dots stay square).
 */
export function downscaleMono(raster: MonoRaster, width: number, height: number): MonoImage {
  const outWidth = Math.max(1, Math.round(width));
  const outHeight = Math.max(1, Math.round(height));
  if (outWidth >= raster.widthPx && outHeight >= raster.heightPx) return monoToImage(raster);

  const columns = spans(raster.widthPx, Math.min(outWidth, raster.widthPx));
  const rows = spans(raster.heightPx, Math.min(outHeight, raster.heightPx));
  const w = columns.length;
  const h = rows.length;

  // Horizontal pass: each source row averaged into w columns.
  const row = new Uint8Array(raster.widthPx);
  const partial = new Float32Array(w * raster.heightPx);
  for (let y = 0; y < raster.heightPx; y++) {
    for (let x = 0; x < raster.widthPx; x++) row[x] = getPixel(raster, x, y) ? 1 : 0;
    for (let x = 0; x < w; x++) {
      const { start, weights } = columns[x]!;
      let ink = 0;
      for (let k = 0; k < weights.length; k++) ink += row[start + k]! * weights[k]!;
      partial[y * w + x] = ink;
    }
  }

  // Vertical pass: those columns averaged into h rows.
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const { start, weights } = rows[y]!;
    for (let x = 0; x < w; x++) {
      let ink = 0;
      for (let k = 0; k < weights.length; k++) ink += partial[(start + k) * w + x]! * weights[k]!;
      const value = Math.round(255 * (1 - Math.min(1, ink)));
      const i = (y * w + x) * 4;
      data[i] = value;
      data[i + 1] = value;
      data[i + 2] = value;
      data[i + 3] = 255;
    }
  }
  return { width: w, height: h, data };
}

/**
 * Paint a raster onto a canvas element for display at `displayWidth` CSS px.
 *
 * At or above 1:1 the canvas holds the raster's own dots, for the browser to
 * enlarge with `image-rendering: pixelated`. Below it, the canvas is sized to
 * the physical screen pixels it will occupy and filled by area averaging, so
 * the browser does no resampling of its own.
 */
export function paintMono(
  canvas: HTMLCanvasElement,
  raster: MonoRaster,
  displayWidth: number,
  devicePixelRatio = 1,
): void {
  const target = displayWidth * devicePixelRatio;
  const image =
    target >= raster.widthPx
      ? monoToImage(raster)
      : downscaleMono(raster, target, (target * raster.heightPx) / raster.widthPx);
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d")?.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
}
