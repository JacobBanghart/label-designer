/**
 * When a label is "nobody's work yet", what a label made from a file is
 * called, and what a duplicate should say. Pure, so it is tested without React.
 *
 * Opening the app, or New, leaves an empty "Untitled label N" open. Importing a
 * JSON design or a PDF's pages, or restoring a deleted label, then used to open
 * a label beside it -- leaving the blank one behind in the list, an orphan
 * nobody made on purpose. An untouched blank label is now replaced instead.
 */

import { isBarcodeElement, type LabelDocument } from "../core/document.ts";
import type { Dataset } from "../core/merge.ts";
import { t } from "../i18n/index.ts";
import { untitledName } from "./libraryModel.ts";

/** A name as a whole-string pattern, with `\0` standing for any number. */
function namePattern(name: string): RegExp {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("\0", "\\d+");
  return new RegExp(`^${escaped}$`);
}

/**
 * "Untitled label", "Untitled label 3", or no name at all -- in English (the
 * name labels got before translations, and still the fallback) or in the
 * current language, which is what new labels are named in.
 */
export function isUntitledName(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed === "" || /^Untitled label( \d+)?$/.test(trimmed)) return true;
  return (
    trimmed === untitledName() ||
    namePattern(t("library.untitledNumbered", { n: "\0" })).test(trimmed)
  );
}

/**
 * Whether `doc` is a blank label nobody has worked on: no elements, the default
 * name, and no merge data. Such a label can be replaced without asking.
 */
export function isUntouchedLabel(
  doc: Pick<LabelDocument, "name" | "elements">,
  dataset: Pick<Dataset, "names" | "records">,
): boolean {
  return (
    doc.elements.length === 0 &&
    isUntitledName(doc.name) &&
    dataset.names.length === 0 &&
    dataset.records.length === 0
  );
}

/**
 * Names a browser or OS gives a pasted or captured image. A label called
 * "image" says less than "Untitled label 2", so these do not name one.
 */
const GENERIC_FILE_NAMES = /^(image|blob|pasted image.*|clipboard.*|screenshot|untitled|file)$/i;

/**
 * A label name from a file: "etsy-order-1234.pdf" -> "etsy-order-1234".
 * Null when the file name says nothing (a pasted "image.png").
 */
export function labelNameFromFile(fileName: string): string | null {
  const base = fileName
    .replace(/^.*[\\/]/, "")
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!base || GENERIC_FILE_NAMES.test(base)) return null;
  return base.length > 80 ? `${base.slice(0, 79).trimEnd()}…` : base;
}

/**
 * The name the open label takes when artwork from `fileName` is the first thing
 * put on it, or null to leave the name alone. Only an untouched label is
 * renamed: one the person has named, or started on, keeps its name.
 */
export function nameForImport(
  doc: Pick<LabelDocument, "name" | "elements">,
  dataset: Pick<Dataset, "names" | "records">,
  fileName: string,
  unique: (base: string) => string,
): string | null {
  if (!isUntouchedLabel(doc, dataset)) return null;
  const base = labelNameFromFile(fileName);
  return base ? unique(base) : null;
}

/** What "Duplicate this label" says, and the barcodes worth checking in the copy. */
export function duplicateNotice(copy: Pick<LabelDocument, "name" | "elements">): {
  message: string;
  barcodeIds: string[];
} {
  const barcodeIds = copy.elements.filter(isBarcodeElement).map((el) => el.id);
  const name = copy.name || untitledName();
  if (barcodeIds.length === 0) return { message: t("canvas.duplicate.done", { name }), barcodeIds };
  // A copy is usually made for another product or order, whose code differs.
  return {
    message: t("canvas.duplicate.sameBarcode", { name, count: barcodeIds.length }),
    barcodeIds,
  };
}
