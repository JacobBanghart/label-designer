/**
 * Everything wrong with a merge run, worked out once and shown the same way
 * wherever the run is: the Data tab, the export dialog and the print
 * confirmation.
 *
 * Two kinds, because they mean different things to a run:
 *
 *   - blocking: a record's barcode will not encode, so that label would come
 *     out with the barcode simply missing. Such a record never prints or
 *     exports; the run either stops or skips it, and says which.
 *   - soft: a bound field is empty or cut off. The label prints, but probably
 *     not as meant, so the run asks first.
 *
 * The export dialog used to offer "Export .zip anyway" over a list of soft
 * warnings and then refuse because of a blocking row it had never listed;
 * listing both up front, from one function, is what keeps that from recurring.
 */

import type { LabelDocument } from "../core/document.ts";
import {
  datasetWarnings,
  validateDataset,
  type Dataset,
  type RecordProblem,
} from "../core/merge.ts";
import type { TextMeasureContext } from "../core/textLayout.ts";
import { t } from "../i18n/index.ts";

export interface RunProblems {
  /** Records in the run. */
  total: number;
  /** Records that will not print at all (a barcode that will not encode). */
  blocking: readonly RecordProblem[];
  /** Records that print, but probably not as meant. */
  soft: readonly RecordProblem[];
  /** Rows with a blocking problem, ascending, each once. */
  blockedRows: readonly number[];
  /** Rows that can print, ascending. */
  validRows: readonly number[];
}

/** The problems of every record in `dataset`. Without `measure`, cut-off text is not checked. */
export function runProblems(
  doc: LabelDocument,
  dataset: Dataset,
  measure?: TextMeasureContext | null,
): RunProblems {
  const blocking = validateDataset(doc, dataset);
  const soft = datasetWarnings(doc, dataset, measure);
  const blocked = new Set(blocking.map((p) => p.row));
  const total = dataset.records.length;
  const validRows: number[] = [];
  for (let row = 0; row < total; row++) if (!blocked.has(row)) validRows.push(row);
  return {
    total,
    blocking,
    soft,
    blockedRows: [...blocked].sort((a, b) => a - b),
    validRows,
  };
}

export function hasProblems(problems: RunProblems): boolean {
  return problems.blocking.length > 0 || problems.soft.length > 0;
}

/** The dataset without its blocked rows: what "Print/Export the N valid labels" sends. */
export function validRecords(dataset: Dataset, problems: RunProblems): Dataset {
  if (problems.blockedRows.length === 0) return dataset;
  const blocked = new Set(problems.blockedRows);
  return { ...dataset, records: dataset.records.filter((_, row) => !blocked.has(row)) };
}

/**
 * Rows by their 1-based numbers, as the Data tab shows them: "row 3",
 * "rows 3 and 7", "rows 3, 7 and 9", or "rows 3, 7, 9, 12 and 4 more".
 */
export function rowList(rows: readonly number[], shown = 4): string {
  const numbers = rows.map((row) => String(row + 1));
  if (numbers.length === 0) return t("data.rows.none");
  if (numbers.length === 1) return t("data.rows.one", { row: numbers[0]! });
  const separator = t("data.rows.separator");
  if (numbers.length > shown + 1) {
    return t("data.rows.more", {
      list: numbers.slice(0, shown).join(separator),
      count: numbers.length - shown,
    });
  }
  return t("data.rows.list", {
    list: numbers.slice(0, -1).join(separator),
    last: numbers.at(-1)!,
  });
}

/** Headline for the blocking rows, e.g. "2 of 10 records won’t print: their barcode won’t encode." */
export function blockingSummary(problems: RunProblems): string | null {
  const rows = problems.blockedRows.length;
  if (rows === 0) return null;
  if (problems.total === 1) return t("data.run.blockingOne");
  return t("data.run.blocking", { rows, total: problems.total });
}

/** Headline for the soft problems, e.g. "3 of 10 records may not print as intended." */
export function softSummary(problems: RunProblems): string | null {
  const rows = new Set(problems.soft.map((p) => p.row)).size;
  if (rows === 0) return null;
  return problems.total === 1
    ? t("data.run.softOne")
    : t("data.run.soft", { rows, total: problems.total });
}

export type RunVerb = "Print" | "Export";

/**
 * The go-ahead button for a run with `problems`, or null when nothing in it
 * can go: "Print", "Print anyway", or "Print the 8 valid labels".
 */
export function runGoLabel(
  problems: RunProblems,
  verb: RunVerb,
  plain: string = verb,
): string | null {
  if (problems.blockedRows.length > 0) {
    const valid = problems.validRows.length;
    if (valid === 0) return null;
    return t("data.run.goValid", { verb, count: valid });
  }
  // The bare verb is translated here; a caller's own wording ("Export PDF")
  // arrives already in the current language.
  if (plain === verb) {
    return problems.soft.length > 0
      ? t("data.run.anywayVerb", { verb })
      : t("data.run.verb", { verb });
  }
  return problems.soft.length > 0 ? t("data.run.anyway", { action: plain }) : plain;
}

/** What going ahead leaves out, for the dialog and the report afterwards; null when nothing. */
export function skippedNote(problems: RunProblems): string | null {
  if (problems.blockedRows.length === 0 || problems.validRows.length === 0) return null;
  const rows = rowList(problems.blockedRows);
  return t("data.run.skippedNote", {
    rows,
    count: problems.validRows.length,
    total: problems.total,
  });
}

/** Appended to the success report of a run that skipped rows. */
export function skippedReport(problems: RunProblems): string {
  if (problems.blockedRows.length === 0) return "";
  const rows = rowList(problems.blockedRows);
  return ` ${t("data.run.skippedReport", { rows })}`;
}

/**
 * The part of `problems` that concerns `rows` -- a run of fewer records than
 * the dataset, like "Print this record only" -- keeping each problem's
 * dataset row, so the list still says "Row 7" and its link still lands there.
 */
export function onlyRows(problems: RunProblems, rows: readonly number[]): RunProblems {
  const keep = new Set(rows);
  const blocking = problems.blocking.filter((p) => keep.has(p.row));
  const blocked = new Set(blocking.map((p) => p.row));
  return {
    total: rows.length,
    blocking,
    soft: problems.soft.filter((p) => keep.has(p.row)),
    blockedRows: problems.blockedRows.filter((row) => keep.has(row)),
    validRows: rows.filter((row) => !blocked.has(row)),
  };
}
