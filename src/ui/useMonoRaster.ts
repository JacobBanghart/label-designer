/**
 * The printer's 1-bit raster of a document, kept up to date as it changes.
 *
 * Rasterizing runs the real print path (`rasterizeDocument`), never an
 * approximation of it, so anything shown from this is what will burn.
 * Debounced: rasterizing a 4x6 label on every keystroke is wasteful. While a
 * new raster is on its way the previous one stays, so the view never flashes
 * blank.
 */

import { useEffect, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import type { MonoRaster } from "../core/raster.ts";
import { rasterizeDocument } from "../raster/index.ts";

export function useMonoRaster(
  doc: LabelDocument,
  enabled = true,
  delayMs = 200,
): { raster: MonoRaster | null; error: string | null } {
  const [raster, setRaster] = useState<MonoRaster | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      rasterizeDocument(doc)
        .then((next) => {
          if (cancelled) return;
          setRaster(next);
          setError(null);
        })
        .catch((err: unknown) => {
          if (!cancelled) setError(err instanceof Error ? err.message : String(err));
        });
    }, delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [doc, enabled, delayMs]);

  return { raster: enabled ? raster : null, error: enabled ? error : null };
}
