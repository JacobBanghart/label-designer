/**
 * The ink report for image elements: how much of what the canvas shows will
 * actually print (see editor/imageTone.ts).
 *
 * Decoding is async, so results arrive a frame or two after the element; they
 * are cached by everything that affects them, so dragging an image around --
 * a new element object on every move -- does not redo the work.
 */

import { useEffect, useState } from "react";

import { isImageElement, type Element, type ImageElement } from "../core/document.ts";
import { inkReport, losesMostInk } from "../editor/imageTone.ts";

const cache = new Map<string, boolean>();
const MAX_CACHED = 200;

function cacheKey(el: ImageElement): string {
  const w = Math.max(1, Math.round(el.widthPx));
  const h = Math.max(1, Math.round(el.heightPx));
  return `${w}x${h}|${el.halftone}|${el.threshold}|${el.invert}|${el.src}`;
}

async function analyse(el: ImageElement): Promise<boolean> {
  const key = cacheKey(el);
  const hit = cache.get(key);
  if (hit !== undefined) return hit;

  const image = new Image();
  image.src = el.src;
  await image.decode();
  const w = Math.max(1, Math.round(el.widthPx));
  const h = Math.max(1, Math.round(el.heightPx));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  // Exactly what the rasterizer does: the image drawn at its on-label size.
  ctx.drawImage(image, 0, 0, w, h);
  const lost = losesMostInk(inkReport(ctx.getImageData(0, 0, w, h).data, w, h, el), w, h);

  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value!);
  cache.set(key, lost);
  return lost;
}

/** Ids of the images in `elements` whose 1-bit result loses most of their ink. */
export function useInkLossIds(elements: readonly Element[]): ReadonlySet<string> {
  const images = elements.filter(isImageElement);
  const keys = images.map((el) => `${el.id}:${cacheKey(el)}`).join("\n");
  const [lost, setLost] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      images.map((el) =>
        analyse(el).then(
          (isLost) => (isLost ? el.id : null),
          () => null,
        ),
      ),
    ).then((ids) => {
      if (!cancelled) setLost(new Set(ids.filter((id): id is string => id !== null)));
    });
    return () => {
      cancelled = true;
    };
    // `keys` captures everything about the images that matters.
  }, [keys]);

  return lost;
}
