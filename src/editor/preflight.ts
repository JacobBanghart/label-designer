/**
 * Pre-flight checks run before anything is printed or exported.
 *
 * A barcode that cannot be laid out is drawn as nothing at all (see
 * drawBarcodeElement in src/raster) -- deliberately, since a degraded barcode
 * is worse than none. But that made a single-label print or export of a bad
 * barcode succeed, and report success, with the barcode simply missing. Merge
 * runs were already checked per record; this is the same check for the label
 * on screen.
 */

import { isBarcodeElement, type LabelDocument } from "../core/document.ts";
import { barcodeError } from "../core/merge.ts";

export interface BarcodeProblem {
  elementId: string;
  value: string;
  message: string;
}

/** Every barcode in `doc` that would print as nothing, in paint order. */
export function barcodeProblems(doc: LabelDocument): BarcodeProblem[] {
  const problems: BarcodeProblem[] = [];
  for (const el of doc.elements) {
    if (!isBarcodeElement(el)) continue;
    const message = barcodeError(el);
    if (message) problems.push({ elementId: el.id, value: el.value, message });
  }
  return problems;
}
