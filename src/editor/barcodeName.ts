/**
 * What to call a barcode, from its symbology and the value it holds.
 *
 * The "ean13" symbology covers two retail codes: twelve digits are a UPC-A,
 * thirteen an EAN-13 (see core/barcode/ean13.ts). Calling a 12-digit UPC-A an
 * "EAN-13" in the layers list and the inspector named the wrong standard.
 */

import { SYMBOLOGY_LABELS, type Symbology } from "../core/barcode/index.ts";
import type { BarcodeElement } from "../core/document.ts";

/** "Code 128", "QR", "UPC-A", "EAN-13", or "EAN-13 / UPC-A" while undecided. */
export function symbologyName(
  el: Pick<BarcodeElement, "symbology" | "value" | "binding"> & { symbology: Symbology },
): string {
  if (el.symbology !== "ean13" || el.binding) return SYMBOLOGY_LABELS[el.symbology];
  const digits = el.value.replace(/\s/g, "");
  if (/^\d{12}$/.test(digits)) return "UPC-A";
  if (/^\d{13}$/.test(digits)) return "EAN-13";
  return SYMBOLOGY_LABELS.ean13;
}
