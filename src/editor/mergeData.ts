/**
 * Editing a merge dataset: reading a CSV or spreadsheet into one, and removing
 * or restoring a single record.
 *
 * Reading is here rather than in the Data tab so that every way a data file
 * arrives -- the Data tab's Import button, the toolbar's Import, a drop or a
 * paste on the canvas -- goes through the same code and produces the same
 * dataset.
 */

import { t } from "../i18n/index.ts";
import {
  isBarcodeElement,
  isTextElement,
  type LabelDocument,
  type TextElement,
} from "../core/document.ts";
import type { Dataset, MergeRecord } from "../core/merge.ts";
import { parseCsv, parseTable } from "./csv.ts";
import { createTextElement } from "./operations.ts";
import { placeFree } from "./placement.ts";

/** A file that should be read as merge data rather than placed as an image. */
export function isCsvFile(file: { name: string; type: string }): boolean {
  return file.type === "text/csv" || /\.csv$/i.test(file.name);
}

/** A spreadsheet the importer reads: Excel (.xlsx, .xlsm) or OpenDocument (.ods). */
export function isSpreadsheetFile(file: { name: string; type: string }): boolean {
  return (
    /\.(xlsx|xlsm|ods)$/i.test(file.name) ||
    file.type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    file.type === "application/vnd.ms-excel.sheet.macroEnabled.12" ||
    file.type === "application/vnd.oasis.opendocument.spreadsheet"
  );
}

/** Any file the importer reads as merge data: a CSV or a spreadsheet. */
export function isDataFile(file: { name: string; type: string }): boolean {
  return isCsvFile(file) || isSpreadsheetFile(file);
}

/** For file pickers' `accept`: every data file type. */
export const DATA_ACCEPT =
  ".csv,text/csv,text/plain,.xlsx,.xlsm,.ods," +
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet," +
  "application/vnd.oasis.opendocument.spreadsheet";

export type CsvReadResult = { ok: true; dataset: Dataset } | { ok: false; error: string };

/** Read and parse a CSV file into a dataset, its headings as the variables. */
export async function readCsvFile(file: Blob): Promise<CsvReadResult> {
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { ok: false, error: t("data.import.unreadable") };
  }
  const result = parseCsv(text);
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, dataset: { names: result.parsed.headers, records: result.parsed.rows } };
}

/** One sheet of a workbook, as offered in the sheet picker. */
export interface SheetChoice {
  name: string;
  /** Rows of shown text, header first. */
  rows: readonly (readonly string[])[];
}

/**
 * Asks which sheet of a workbook to import, resolving to its index, or null
 * when the user cancels. Only asked when more than one sheet has data.
 */
export type PickSheet = (
  sheets: readonly SheetChoice[],
  fileName: string,
) => Promise<number | null>;

export type DataReadResult = CsvReadResult | { ok: false; cancelled: true };

/**
 * Read a CSV or spreadsheet into a dataset. A workbook's first sheet with
 * data is used, unless several have data: then `pickSheet` asks.
 *
 * The spreadsheet reader is loaded only when a spreadsheet arrives.
 */
export async function readDataFile(
  file: File,
  options: { pickSheet?: PickSheet; locale?: string } = {},
): Promise<DataReadResult> {
  if (!isSpreadsheetFile(file) || isCsvFile(file)) return readCsvFile(file);
  const { readSpreadsheet, LIMITS } = await import("./spreadsheet/index.ts");
  if (file.size > LIMITS.fileBytes) {
    return { ok: false, error: t("data.import.tooLarge", { mb: LIMITS.fileBytes / 1024 / 1024 }) };
  }
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { ok: false, error: t("data.import.unreadable") };
  }
  const result = await readSpreadsheet(bytes, { locale: options.locale });
  if (!result.ok) return result;
  const sheets = result.sheets.filter((sheet) => sheet.rows.length > 0);
  if (sheets.length === 0) return { ok: false, error: t("data.import.emptySpreadsheet") };
  let index = 0;
  if (sheets.length > 1 && options.pickSheet) {
    const picked = await options.pickSheet(sheets, file.name);
    if (picked === null) return { ok: false, cancelled: true };
    index = picked;
  }
  const parsed = parseTable(sheets[index]!.rows);
  if (!parsed.ok) {
    return {
      ok: false,
      error:
        sheets.length > 1
          ? t("data.import.sheetError", { sheet: sheets[index]!.name, error: parsed.error })
          : parsed.error,
    };
  }
  return { ok: true, dataset: { names: parsed.parsed.headers, records: parsed.parsed.rows } };
}

/** What a data import did, in a sentence. */
export function describeImport(fileName: string, dataset: Dataset): string {
  return t("data.import.done", {
    file: fileName,
    rows: dataset.records.length,
    columns: dataset.names.length,
    names: dataset.names.join(", "),
  });
}

/** A copy of `dataset` without the record at `index`. */
export function removeRecord(dataset: Dataset, index: number): Dataset {
  if (index < 0 || index >= dataset.records.length) return dataset;
  return { ...dataset, records: dataset.records.filter((_, i) => i !== index) };
}

/** A copy of `dataset` with `record` put back at `index` (clamped). */
export function insertRecord(dataset: Dataset, index: number, record: MergeRecord): Dataset {
  const at = Math.max(0, Math.min(index, dataset.records.length));
  return {
    ...dataset,
    records: [...dataset.records.slice(0, at), record, ...dataset.records.slice(at)],
  };
}

/**
 * What a CSV import onto existing data did, in a sentence, for the notice
 * that offers Undo. "Replaced 0 rows" for a first import was nonsense: with no
 * rows before, it loaded them.
 */
export function replacedMessage(previous: Dataset, next: Dataset, fileName: string): string {
  return previous.records.length === 0
    ? t("data.import.loaded", { rows: next.records.length, file: fileName })
    : t("data.import.replaced", {
        before: previous.records.length,
        rows: next.records.length,
        file: fileName,
      });
}

/**
 * A record of what `doc` shows now for each of `names`: the literal text or
 * value its bound elements carry. Used as the first row when a template brings
 * variables, so the Data tab is not empty and the label does not change.
 */
export function sampleRecord(doc: LabelDocument, names: readonly string[]): MergeRecord {
  const record: Record<string, string> = Object.fromEntries(names.map((name) => [name, ""]));
  for (const el of doc.elements) {
    if (isTextElement(el) && el.binding && names.includes(el.binding)) record[el.binding] = el.text;
    if (isBarcodeElement(el) && el.binding && names.includes(el.binding)) {
      record[el.binding] = el.value;
    }
  }
  return record;
}

/**
 * Add `names` as variables. If there are no records yet, `sample` becomes the
 * first one, so the new variables have somewhere to hold a value.
 */
export function addVariables(
  dataset: Dataset,
  names: readonly string[],
  sample?: MergeRecord,
): Dataset {
  const merged = [...new Set([...dataset.names, ...names])];
  const fill = (record: MergeRecord) =>
    Object.fromEntries(merged.map((name) => [name, record[name] ?? ""]));
  const records =
    dataset.records.length > 0 ? dataset.records.map(fill) : sample ? [fill(sample)] : [];
  return { names: merged, records };
}

/**
 * A text box reading `name`, in free space on the label: the Data tab's
 * "Insert", so binding a variable does not mean going to Design, adding text,
 * and picking the column under Source. One line tall and shrinking to fit,
 * since a variable's values vary in length. Shows `sample` (the previewed
 * record's value) or else the variable's name until it is resolved.
 */
export function createBoundText(doc: LabelDocument, name: string, sample?: string): TextElement {
  const base = createTextElement(doc, sample?.trim() ? sample : name);
  const heightPx = Math.round(base.fontSizePx * 1.3);
  return placeFree(doc, {
    ...base,
    heightPx,
    y: base.y + Math.round((base.heightPx - heightPx) / 2),
    verticalAlign: "middle",
    binding: name,
    shrinkToFit: true,
  });
}
