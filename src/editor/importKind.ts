/**
 * What the toolbar's Import button should do with a file, by its type.
 *
 * Import used to take only .json label designs, so a shipping-label PDF -- the
 * most common thing anyone imports -- was refused there and only worked through
 * the Image button. One Import now takes anything the app can use and routes it.
 */

import { isPdfFile } from "./importPdf.ts";
import { DATA_ACCEPT, isDataFile } from "./mergeData.ts";

export type ImportKind =
  /** A saved label design: opened as a label of its own. */
  | "label"
  /** A PDF or image: placed on the open label, as the Image button does. */
  | "artwork"
  /** A CSV or spreadsheet: loaded as the open label's merge data. */
  | "data";

/** For the file picker's `accept`. */
export const IMPORT_ACCEPT = `application/json,.json,application/pdf,.pdf,image/*,${DATA_ACCEPT.replace(",text/plain", "")}`;

/** For messages and tooltips: what Import takes, in words. */
export const IMPORT_TYPES_TEXT =
  "a label design (.json), a PDF or image (PNG, JPEG, GIF, WebP, SVG) for the label, or merge data (.csv, .xlsx, .ods)";

export function importKind(file: { name: string; type: string }): ImportKind | null {
  const name = file.name.toLowerCase();
  if (file.type === "application/json" || name.endsWith(".json")) return "label";
  if (isPdfFile(file) || file.type.startsWith("image/")) return "artwork";
  if (isDataFile(file)) return "data";
  return null;
}
