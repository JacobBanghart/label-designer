/**
 * Making an image's white transparent, as a deliberate per-image action.
 *
 * Image import used to flatten every picture onto white, so a logo's
 * transparent background was stored as opaque white. Opaque light pixels clear
 * the label (the rasterizer paints them white, as the canvas shows them), so
 * those images still erase whatever sits beneath them. Import now keeps
 * transparency, but images saved before that still carry the white box.
 *
 * Nothing in a stored image says which import made it: an old flattened logo
 * and a JPEG imported today are both opaque PNGs with a white background. A
 * silent migration would have to guess, and a wrong guess changes someone's
 * picture. So the inspector offers this as a button, only when the image has
 * opaque white to clear, and undo puts it back.
 *
 * Pure functions of RGBA pixels, so they are tested without a browser.
 */

/** Every channel at least this light counts as white paper. */
export const WHITE_CUTOFF = 245;

/**
 * At or above this alpha a pixel is opaque: it clears the label. Matches the
 * rasterizer's cut (raster/index.ts), so "has white to clear" means it prints.
 */
const OPAQUE_ALPHA = 128;

/** Below this share of the image, a few white pixels are not worth a button. */
const MIN_WHITE_SHARE = 0.01;

function isOpaqueWhite(rgba: ArrayLike<number>, i: number): boolean {
  return (
    rgba[i + 3]! >= OPAQUE_ALPHA &&
    rgba[i]! >= WHITE_CUTOFF &&
    rgba[i + 1]! >= WHITE_CUTOFF &&
    rgba[i + 2]! >= WHITE_CUTOFF
  );
}

/** The share (0-1) of an image's pixels that are opaque white. */
export function opaqueWhiteShare(rgba: ArrayLike<number>, width: number, height: number): number {
  const n = width * height;
  if (n === 0) return 0;
  let white = 0;
  for (let p = 0; p < n; p++) if (isOpaqueWhite(rgba, p * 4)) white++;
  return white / n;
}

/** Whether an image has enough opaque white to offer making it transparent. */
export function hasOpaqueWhite(rgba: ArrayLike<number>, width: number, height: number): boolean {
  return opaqueWhiteShare(rgba, width, height) >= MIN_WHITE_SHARE;
}

/**
 * A copy of the pixels with the white taken out: each pixel becomes as
 * transparent as it is light, with its colour adjusted so that over white it
 * looks exactly as before ("colour to alpha"). White goes fully transparent,
 * black stays opaque, and the light grey along an anti-aliased edge goes
 * partly transparent instead of keeping a white halo.
 *
 * Over white paper nothing changes, and the rasterizer decides ink from the
 * colour composited on white, so every pixel that printed black still does.
 * What changes is that light pixels no longer clear the artwork beneath.
 * The input is not changed.
 */
export function clearWhite(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(rgba);
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3]!;
    if (alpha === 0) continue;
    const r = pixels[i]!;
    const g = pixels[i + 1]!;
    const b = pixels[i + 2]!;
    // How far the darkest channel is from white: the share that is ink.
    const share = (255 - Math.min(r, g, b)) / 255;
    if (share === 0) {
      pixels[i + 3] = 0;
      continue;
    }
    // c = c' * share + 255 * (1 - share), solved for c'.
    pixels[i] = 255 - (255 - r) / share;
    pixels[i + 1] = 255 - (255 - g) / share;
    pixels[i + 2] = 255 - (255 - b) / share;
    pixels[i + 3] = alpha * share;
  }
  return pixels;
}
