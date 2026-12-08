/**
 * The printer's resolution: a property of the printer, kept per browser like
 * the other printer settings, not chosen per label.
 *
 * Documents still store geometry in that printer's dots (see CLAUDE.md), so
 * the open label follows this setting: App converts it, and its undo history,
 * whenever the two differ -- on opening a label made for another printer, or
 * on changing this setting.
 */

import { useEffect, useState } from "react";

import { DPI, isSupportedDpi } from "../core/units.ts";

export const PRINTER_DPI_KEY = "label-designer:printer-dpi";

/**
 * The stored resolution, or `fallback` when unset or unreadable. Before this
 * setting existed DPI was chosen per label, so the first run takes the open
 * label's DPI: someone who set up a 300 DPI printer keeps it.
 */
export function readPrinterDpi(
  fallback: number = DPI,
  storage: Pick<Storage, "getItem"> | null = globalThis.localStorage ?? null,
): number {
  try {
    const value = Number(storage?.getItem(PRINTER_DPI_KEY) ?? Number.NaN);
    if (isSupportedDpi(value)) return value;
  } catch {
    // Unreadable storage: the fallback.
  }
  return isSupportedDpi(fallback) ? fallback : DPI;
}

export function usePrinterDpi(fallback: number): [number, (dpi: number) => void] {
  const [dpi, setDpi] = useState(() => readPrinterDpi(fallback));
  useEffect(() => {
    try {
      localStorage.setItem(PRINTER_DPI_KEY, String(dpi));
    } catch {
      // A lost preference is not worth surfacing.
    }
  }, [dpi]);
  return [dpi, setDpi];
}
