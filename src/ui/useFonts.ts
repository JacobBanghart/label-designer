/**
 * The editor's side of the font gate: start loading a bundled family when
 * something shows it, and re-measure once it arrives.
 *
 * Text measured before its face loaded was measured with the fallback, so
 * every memo over a text layout depends on `useFontsVersion()` -- it ticks when
 * a face lands and the layout is computed again with the real metrics, the
 * same ones the rasterizer (which awaits the load) prints with.
 */

import { useEffect, useSyncExternalStore } from "react";

import { fontLoader } from "../core/fonts.ts";

export function useFontsVersion(): number {
  return useSyncExternalStore(fontLoader.subscribe, fontLoader.version, fontLoader.version);
}

/** Load `family` if it is a bundled one; a no-op for the generics. */
export function useFontFamily(family: string): void {
  useEffect(() => {
    void fontLoader.loadFamily(family);
  }, [family]);
}

/** Load every bundled face, for UI that previews them all (the font picker). */
export function useAllFonts(): void {
  useEffect(() => {
    void fontLoader.loadAll();
  }, []);
}
