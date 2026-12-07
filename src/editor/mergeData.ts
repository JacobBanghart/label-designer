/**
 * Editing a merge dataset: reading a CSV into one, and removing or restoring a
 * single record.
 *
 * CSV reading is here rather than in the Data tab so that every way a CSV
 * arrives -- the Import CSV button, a drop or a paste on the canvas -- goes
 * through the same code and produces the same dataset.
 */

import {
  isBarcodeElement,
  isTextElement,
  type LabelDocument,
  type TextElement,
} from "../core/document.ts";
import type { Dataset, MergeRecord } from "../core/merge.ts";
import { parseCsv } from "./csv.ts";
import { createTextElement } from "./operations.ts";
import { placeFree } from "./placement.ts";

/** A file that should be read as merge data rather than placed as an image. */
export function isCsvFile(file: { name: string; type: string }): boolean {
  return file.type === "text/csv" || /\.csv$/i.test(file.name);
}

export type CsvReadResult = { ok: true; dataset: Dataset } | { ok: false; error: string };

/** Read and parse a CSV file into a dataset, its headings as the variables. */
export async function readCsvFile(file: Blob): Promise<CsvReadResult> {
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { ok: false, error: "Could not read that file" };
  }
  const result = parseCsv(text);
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, dataset: { names: result.parsed.headers, records: result.parsed.rows } };
}

/** What a CSV import did, in a sentence. */
export function describeImport(fileName: string, dataset: Dataset): string {
  const rows = dataset.records.length;
  const columns = dataset.names.length;
  return (
    `Imported ${fileName}: ${rows} ${rows === 1 ? "record" : "records"}, ` +
    `${columns} ${columns === 1 ? "column" : "columns"} (${dataset.names.join(", ")}).`
  );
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
  const rows = (n: number) => `${n} ${n === 1 ? "row" : "rows"}`;
  return previous.records.length === 0
    ? `Loaded ${rows(next.records.length)} from ${fileName}.`
    : `Replaced ${rows(previous.records.length)} with ${rows(next.records.length)} from ${fileName}.`;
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
