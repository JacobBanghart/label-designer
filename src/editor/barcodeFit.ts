/**
 * A barcode's box sized to the barcode it holds.
 *
 * Bars are a whole number of printer dots wide (core/barcode), so a symbol
 * fills its box only when the box happens to be a multiple of its module
 * count. Otherwise the bars round down and sit centred in empty slack -- on a
 * 512-dot box a short Code 128 used 396 -- and the selection box, the
 * off-label warning and Place on label all measured the slack as if it were
 * barcode. So the box is kept equal to the symbol, quiet zone included (the
 * quiet zone is part of the barcode: scanners need it).
 */

import { encodeBarcode, isSquareSymbology, layoutBarcode } from "../core/barcode/index.ts";
import { placeBarcode } from "../core/barcode/placement.ts";
import type { BarcodeElement } from "../core/document.ts";
import type { LabelGeometry } from "../core/label.ts";

/** Big enough for any symbol to lay out, so its module count can be read back. */
const UNBOUNDED = 1_000_000;

/** Modules across the symbol, quiet zone included; null when the value does not encode. */
function modulesAcross(el: BarcodeElement): number | null {
  const result = layoutBarcode(
    { symbology: el.symbology, value: el.value, ecc: el.ecc },
    { widthPx: UNBOUNDED, heightPx: UNBOUNDED },
  );
  return result.ok ? result.layout.widthPx / result.layout.moduleSizePx : null;
}

/**
 * A PDF417's box height at `module` dots: its rows as tall as the box makes
 * them, without the slack below the last row, and never shorter than the
 * standard's three-module rows allow. Any other barcode keeps the height it
 * has: its bars stretch to fill it.
 */
function stackedHeight(el: BarcodeElement, widthPx: number, module: number): number {
  if (el.symbology !== "pdf417") return el.heightPx;
  const spec = { symbology: el.symbology, value: el.value, ecc: el.ecc };
  const symbol = encodeBarcode(spec);
  if (symbol.kind !== "stacked") return el.heightPx;
  // Rows of three modules, and the two-module quiet zone above and below.
  const minimum = (symbol.rows.length * 3 + 4) * module;
  const laid = layoutBarcode(spec, { widthPx, heightPx: Math.max(el.heightPx, minimum) });
  return laid.ok ? laid.layout.heightPx : el.heightPx;
}

/** Dots per module the barcode draws at in its current box, or null if it does not draw. */
export function barcodeModuleSize(el: BarcodeElement): number | null {
  const placed = placeBarcode(el);
  return placed.ok ? placed.placement.layout.moduleSizePx : null;
}

/**
 * `el` with its box shrunk or grown to the symbol at `moduleSizePx` dots a
 * module (by default, whatever its box gives now), about the same centre so a
 * rotated barcode stays put. `within`, when given, caps the module size so the
 * symbol still fits across the printable part of the label. A value that does
 * not encode leaves the element as it is.
 */
export function fitBarcodeBox(
  el: BarcodeElement,
  moduleSizePx: number | null = barcodeModuleSize(el),
  within?: LabelGeometry,
): BarcodeElement {
  const modules = modulesAcross(el);
  if (modules === null || moduleSizePx === null) return el;

  const square = isSquareSymbology(el.symbology);
  let module = moduleSizePx;
  if (within) {
    const roomX = within.widthPx - 2 * within.unprintableXPx;
    const roomY = within.heightPx - 2 * within.unprintableYPx;
    const room = square ? Math.min(roomX, roomY) : roomX;
    module = Math.min(module, Math.floor(room / modules));
  }
  module = Math.max(1, module);

  const widthPx = modules * module;
  const heightPx = square ? widthPx : stackedHeight(el, widthPx, module);
  if (widthPx === el.widthPx && heightPx === el.heightPx) return el;
  return {
    ...el,
    x: el.x + Math.round((el.widthPx - widthPx) / 2),
    y: el.y + Math.round((el.heightPx - heightPx) / 2),
    widthPx,
    heightPx,
  };
}

/**
 * After the content of a barcode changes (value, symbology, error correction),
 * the box follows it at the same bar width: more data makes a longer barcode,
 * not thinner bars, which is how a scanner would want it. Thinner only when
 * the longer barcode would no longer fit across the label.
 */
export function refitAfterContentChange(
  before: BarcodeElement,
  after: BarcodeElement,
  geometry: LabelGeometry,
): BarcodeElement {
  const module = barcodeModuleSize(before) ?? barcodeModuleSize(after);
  return fitBarcodeBox(after, module, geometry);
}
