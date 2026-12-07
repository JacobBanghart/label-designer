/**
 * A label's thumbnail in the list, rendered the first time its row scrolls into
 * view. See thumbnails.ts for the cost limits.
 */

import { useEffect, useRef, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import { rasterizeDocument } from "../raster/index.ts";
import { enqueue, rasterToDataUrl, thumbCache } from "./thumbnails.ts";

/** CSS px of the square the thumbnail fits in. */
const BOX = 36;

export function LibraryThumb({ doc, cacheKey }: { doc: LabelDocument; cacheKey: string }) {
  const [src, setSrc] = useState<string | null>(() => thumbCache.get(cacheKey) ?? null);
  const ref = useRef<HTMLSpanElement>(null);
  // The document to render when the row is reached, without re-running the
  // effect for every edit of the open label: only a new save (key) does that.
  const docRef = useRef(doc);
  docRef.current = doc;

  useEffect(() => {
    const cached = thumbCache.get(cacheKey);
    if (cached) {
      setSrc(cached);
      return;
    }
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    let cancelled = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      void enqueue(async () => {
        if (cancelled) return;
        const raster = await rasterizeDocument(docRef.current);
        const url = rasterToDataUrl(raster, BOX * Math.min(2, window.devicePixelRatio || 1));
        thumbCache.set(cacheKey, url);
        if (!cancelled) setSrc(url);
      }).catch(() => {
        // A label that cannot render keeps its blank tile; the editor reports why.
      });
    });
    observer.observe(element);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [cacheKey]);

  // The previous image stays while a newer one renders, so it never flashes.
  return (
    <span className="library-thumb" ref={ref} aria-hidden="true">
      {src && <img src={src} alt="" />}
    </span>
  );
}
