/**
 * The browser side of "Make white transparent" (see editor/imageWhite.ts):
 * decoding an image element's pixels, and encoding the cleared ones back.
 *
 * Both work at the image's natural size, the size import stored it at, so the
 * stored picture is never resampled.
 */

import { useEffect, useState } from "react";

import { clearWhite, hasOpaqueWhite } from "../editor/imageWhite.ts";

const cache = new Map<string, boolean>();
const MAX_CACHED = 50;

async function decode(src: string): Promise<ImageData | null> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (width === 0 || height === 0) return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  return ctx.getImageData(0, 0, width, height);
}

async function analyse(src: string): Promise<boolean> {
  const hit = cache.get(src);
  if (hit !== undefined) return hit;
  const data = await decode(src);
  const white = data ? hasOpaqueWhite(data.data, data.width, data.height) : false;
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value!);
  cache.set(src, white);
  return white;
}

/** Whether the image has opaque white to clear; null until it has been decoded. */
export function useHasOpaqueWhite(src: string): boolean | null {
  const [result, setResult] = useState<{ src: string; white: boolean } | null>(null);
  useEffect(() => {
    let cancelled = false;
    analyse(src).then(
      (white) => !cancelled && setResult({ src, white }),
      () => !cancelled && setResult({ src, white: false }),
    );
    return () => {
      cancelled = true;
    };
  }, [src]);
  return result?.src === src ? result.white : null;
}

/** The image with its opaque white made transparent, as a PNG data URI; null if it can't be read. */
export async function makeWhiteTransparent(src: string): Promise<string | null> {
  const data = await decode(src);
  if (!data) return null;
  const canvas = document.createElement("canvas");
  canvas.width = data.width;
  canvas.height = data.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // `data` is this call's own decoded copy, so writing the result into it is safe.
  data.data.set(clearWhite(data.data));
  ctx.putImageData(data, 0, 0);
  const out = canvas.toDataURL("image/png");
  cache.set(out, false);
  return out;
}
