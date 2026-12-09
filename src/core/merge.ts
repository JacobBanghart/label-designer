/**
 * Mail merge: variables, records, and resolving a document against one.
 *
 * Lives in core because every consumer must agree on what a bound element
 * renders as -- the on-screen preview, the 1-bit preview, the rasterizer, and
 * the batch printer. Resolving in one place means the record you previewed is
 * definitionally the label that prints.
 *
 * A dataset is deliberately just names and rows of strings. Types, formats and
 * validation belong to whatever system exported the CSV; this app prints
 * labels. The one exception is barcodes, which are validated per record because
 * an unscannable barcode is indistinguishable from a good one until someone
 * tries to use it.
 */

import {
  isBarcodeElement,
  isTextElement,
  type BarcodeElement,
  type Element,
  type LabelDocument,
  type TextElement,
} from "./document.ts";
import { t } from "../i18n/index.ts";
import { layoutBarcode } from "./barcode/index.ts";
import { documentGeometry } from "./label.ts";
import { layoutText, type TextMeasureContext } from "./textLayout.ts";

/** One row of merge data. Keys are variable names. */
export type MergeRecord = Readonly<Record<string, string>>;

export interface Dataset {
  /** Variable names, in the order they should be offered to the user. */
  names: readonly string[];
  records: readonly MergeRecord[];
}

export const EMPTY_DATASET: Dataset = { names: [], records: [] };

/**
 * Variable names are matched case-insensitively and ignoring surrounding
 * whitespace, because CSV headers exported from real systems are inconsistent
 * about both and a silent non-match renders an empty label.
 */
function normaliseKey(name: string): string {
  return name.trim().toLowerCase();
}

export function lookup(record: MergeRecord, name: string): string | undefined {
  const direct = record[name];
  if (direct !== undefined) return direct;
  const want = normaliseKey(name);
  for (const [key, value] of Object.entries(record)) {
    if (normaliseKey(key) === want) return value;
  }
  return undefined;
}

/** Every variable name referenced by an element binding, in document order. */
export function boundNames(doc: LabelDocument): string[] {
  const names: string[] = [];
  for (const el of doc.elements) {
    const binding = (isTextElement(el) || isBarcodeElement(el)) && el.binding;
    if (binding && !names.includes(binding)) names.push(binding);
  }
  return names;
}

function resolveElement(el: Element, record: MergeRecord): Element {
  if (isTextElement(el) && el.binding) {
    const value = lookup(record, el.binding);
    return value === undefined ? el : { ...el, text: value };
  }
  if (isBarcodeElement(el) && el.binding) {
    const value = lookup(record, el.binding);
    return value === undefined ? el : { ...el, value };
  }
  return el;
}

/**
 * A copy of `doc` with every bound element filled in from `record`.
 *
 * A variable the record does not carry leaves the element's own value in place
 * rather than blanking it. That keeps a partially-matched CSV printing
 * something recognisable, and makes the mismatch visible in the preview instead
 * of producing a page of blank labels.
 */
export function resolveDocument(doc: LabelDocument, record: MergeRecord): LabelDocument {
  if (doc.elements.every((el) => !((isTextElement(el) || isBarcodeElement(el)) && el.binding))) {
    return doc;
  }
  return { ...doc, elements: doc.elements.map((el) => resolveElement(el, record)) };
}

/* --------------------------------------------------------------------------
 * Pre-flight validation
 * -------------------------------------------------------------------------- */

export interface RecordProblem {
  /** Index into the dataset's records. */
  row: number;
  elementId: string;
  message: string;
}

/**
 * Why `el` would print as nothing when it carries `value`, or null if it prints.
 *
 * Asks exactly what the rasterizer asks -- layoutBarcode at the element's box
 * -- because the rasterizer silently draws nothing on any failure. Checking
 * only that the value encodes missed a value that encodes but needs more
 * modules than the box has pixels: valid here, absent on the label.
 */
export function barcodeError(el: BarcodeElement, value: string = el.value): string | null {
  const result = layoutBarcode(
    { symbology: el.symbology, value, ecc: el.ecc },
    { widthPx: el.widthPx, heightPx: el.heightPx },
  );
  return result.ok ? null : result.error;
}

/**
 * Check every record against every barcode before printing any of them.
 *
 * This is the payoff for holding the whole dataset: a value that cannot be
 * encoded, or that needs more modules than its box has pixels, is found at
 * design time rather than after fifty labels have already been printed.
 */
export function validateDataset(doc: LabelDocument, dataset: Dataset): RecordProblem[] {
  const barcodes = doc.elements.filter(isBarcodeElement);
  if (barcodes.length === 0) return [];

  const problems: RecordProblem[] = [];
  dataset.records.forEach((record, row) => {
    for (const el of barcodes) {
      const value = el.binding ? (lookup(record, el.binding) ?? el.value) : el.value;
      const error = barcodeError(el, value);
      if (error) problems.push({ row, elementId: el.id, message: error });
    }
  });
  return problems;
}

/**
 * Records that will print, but probably not as intended -- warnings, not
 * errors, so they never block a run the way validateDataset's problems do.
 *
 *   - A bound text field that is empty: a blank name prints a blank badge.
 *   - Bound text that does not fit its box: the label prints it cut off
 *     (see the overflow policy in core/textLayout.ts), even though the record
 *     previewed while designing fitted.
 *
 * Kept apart from validateDataset because the two mean different things to a
 * run -- refuse versus ask -- and because measuring text needs a 2D context,
 * which core does not own. Without `measure` only empty fields are checked.
 * Variables the record does not carry at all are left to missingNames: the
 * element keeps its own text then, so it is not blank.
 */
export function datasetWarnings(
  doc: LabelDocument,
  dataset: Dataset,
  measure?: TextMeasureContext | null,
): RecordProblem[] {
  const texts = doc.elements.filter(isTextElement).filter((el) => el.binding);
  if (texts.length === 0) return [];

  const problems: RecordProblem[] = [];
  dataset.records.forEach((record, row) => {
    for (const el of texts) {
      const value = lookup(record, el.binding!);
      if (value === undefined) continue;
      if (value.trim() === "") {
        problems.push({
          row,
          elementId: el.id,
          message: t("inspector.merge.empty", { column: el.binding! }),
        });
      } else if (measure) {
        const layout = layoutText(measure, { ...el, text: value });
        if (layout.overflow) {
          problems.push({
            row,
            elementId: el.id,
            message: t("inspector.merge.overflow", { column: el.binding! }),
          });
        } else if (
          layout.heightPx > el.heightPx &&
          runsOffLabel({ ...el, heightPx: layout.heightPx }, doc) &&
          !runsOffLabel(el, doc)
        ) {
          problems.push({
            row,
            elementId: el.id,
            message: t("inspector.merge.offLabel", { column: el.binding! }),
          });
        }
      }
    }
  });
  return problems;
}

/**
 * Whether any corner of a (rotated) box lies outside the label: an
 * auto-height box that grew for a long record can run off the bottom.
 */
function runsOffLabel(el: TextElement, doc: LabelDocument): boolean {
  const { widthPx, heightPx } = documentGeometry(doc);
  const radians = (el.rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const cx = el.x + el.widthPx / 2;
  const cy = el.y + el.heightPx / 2;
  // Half a pixel of slack: a box drawn flush with the edge is on the label.
  return [-1, 1].some((sx) =>
    [-1, 1].some((sy) => {
      const dx = (sx * el.widthPx) / 2;
      const dy = (sy * el.heightPx) / 2;
      const x = cx + dx * cos - dy * sin;
      const y = cy + dx * sin + dy * cos;
      return x < -0.5 || y < -0.5 || x > widthPx + 0.5 || y > heightPx + 0.5;
    }),
  );
}

/** Missing variables, i.e. names bound in the design but absent from the data. */
export function missingNames(doc: LabelDocument, dataset: Dataset): string[] {
  const have = new Set(dataset.names.map(normaliseKey));
  return boundNames(doc).filter((name) => !have.has(normaliseKey(name)));
}
