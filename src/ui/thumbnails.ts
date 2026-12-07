/**
 * Small 1-bit thumbnails for the label list.
 *
 * Rendered from the real rasterizer, lazily: only for rows on screen, one at a
 * time so a long list cannot stall the page, and only again when a label's
 * saved version changes (its `updatedAt`). Kept in memory, never in storage,
 * where they would compete with the labels for the quota.
 */

import type { LabelDocument } from "../core/document.ts";
import type { MonoRaster } from "../core/raster.ts";
import { downscaleMono } from "./monoImage.ts";

/** A bounded map that forgets the least recently used entry first. */
export class LruCache<V> {
  private readonly entries = new Map<string, V>();
  private readonly limit: number;

  constructor(limit: number) {
    this.limit = limit;
  }

  get(key: string): V | undefined {
    const value = this.entries.get(key);
    if (value === undefined) return undefined;
    // Re-inserting moves it to the newest end.
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  set(key: string, value: V): void {
    this.entries.delete(key);
    this.entries.set(key, value);
    while (this.entries.size > this.limit) {
      this.entries.delete(this.entries.keys().next().value!);
    }
  }

  get size(): number {
    return this.entries.size;
  }
}

/**
 * Identifies one rendering of a label: its id and when it was last saved. A
 * save that changes it changes the key, which is the invalidation.
 */
export function thumbKey(doc: Pick<LabelDocument, "id">, updatedAt: number): string {
  return `${doc.id}@${updatedAt}`;
}

/** The largest size with the label's aspect that fits in `box` x `box`. */
export function fitInBox(widthPx: number, heightPx: number, box: number) {
  const scale = box / Math.max(widthPx, heightPx);
  return {
    width: Math.max(1, Math.round(widthPx * scale)),
    height: Math.max(1, Math.round(heightPx * scale)),
  };
}

/** Thumbnails as PNG data URIs, a kilobyte or two each. */
export const thumbCache = new LruCache<string>(60);

let queue: Promise<unknown> = Promise.resolve();

/** Run `job` after every job queued before it, so renders never overlap. */
export function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

/** Paint a raster into a `box`-sized PNG, area-averaged so thin strokes survive. */
export function rasterToDataUrl(raster: MonoRaster, box: number): string {
  const { width, height } = fitInBox(raster.widthPx, raster.heightPx, box);
  const image = downscaleMono(raster, width, height);
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d")?.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
  return canvas.toDataURL("image/png");
}
