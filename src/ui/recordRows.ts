/**
 * The Data tab's list of every record, for datasets too long to step through.
 *
 * Stepping record by record was the only way through the data: finding row 37
 * of 120, or the rows that will not print, meant typing numbers or following
 * the first five problem links. Past ROW_LIST_THRESHOLD records the tab lists
 * them all, filterable, each with a badge for what is wrong with it. Pure, so
 * it is tested without React.
 */

import type { Dataset, RecordProblem } from "../core/merge.ts";
import { t } from "../i18n/index.ts";

/** More records than this get the list. A handful are quicker to step through. */
export const ROW_LIST_THRESHOLD = 10;
/** Rows drawn at once; filtering finds the rest. */
export const ROW_LIST_LIMIT = 200;

export interface RecordRow {
  /** Index into the dataset's records. */
  index: number;
  /** The first few values, for recognising the row. */
  summary: string;
  /** Problems that stop it printing (a barcode that will not encode). */
  errors: number;
  /** Problems it prints with (blank or cut-off bound text). */
  warnings: number;
}

export function recordRows(
  dataset: Dataset,
  errors: readonly RecordProblem[],
  warnings: readonly RecordProblem[],
): RecordRow[] {
  const count = (problems: readonly RecordProblem[]) => {
    const byRow = new Map<number, number>();
    for (const p of problems) byRow.set(p.row, (byRow.get(p.row) ?? 0) + 1);
    return byRow;
  };
  const errorRows = count(errors);
  const warningRows = count(warnings);
  return dataset.records.map((record, index) => {
    const values = dataset.names
      .map((name) => (record[name] ?? "").trim())
      .filter(Boolean)
      .slice(0, 3);
    return {
      index,
      summary: values.length ? values.join(" · ") : t("data.rows.blank"),
      errors: errorRows.get(index) ?? 0,
      warnings: warningRows.get(index) ?? 0,
    };
  });
}

/**
 * Rows whose values contain every word of `query` (or whose number is it),
 * optionally only those with a problem.
 */
export function filterRecordRows(
  rows: readonly RecordRow[],
  dataset: Dataset,
  query: string,
  problemsOnly = false,
): RecordRow[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    if (problemsOnly && row.errors + row.warnings === 0) return false;
    if (words.length === 0) return true;
    if (words.length === 1 && words[0] === String(row.index + 1)) return true;
    const record = dataset.records[row.index] ?? {};
    const text = dataset.names
      .map((name) => record[name] ?? "")
      .join(" ")
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
