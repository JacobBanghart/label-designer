/**
 * Limits on spreadsheet import, and the grid every reader fills.
 *
 * A spreadsheet is untrusted input, and the data ends up in localStorage
 * beside the label, so these are generous for label data -- a few thousand
 * bins or products -- and well short of anything that would hang the tab.
 */

export class SpreadsheetError extends Error {}

export const LIMITS = {
  /** The file as picked or dropped. */
  fileBytes: 20 * 1024 * 1024,
  /** A worksheet or the shared strings, decompressed. */
  partBytes: 64 * 1024 * 1024,
  /** Workbook, styles, relationships, decompressed. */
  metaBytes: 8 * 1024 * 1024,
  /** Rows with anything in them, per sheet, header included. */
  rows: 20_000,
  columns: 256,
  /** Non-empty cells across one sheet. */
  cells: 1_000_000,
} as const;

export interface RawSheet {
  name: string;
  /** Rows of shown text, blank rows dropped, trailing blank cells trimmed. */
  rows: string[][];
}

/** Collects one sheet's non-empty cells by position, inside the limits. */
export interface SheetCollector {
  set(row: number, column: number, text: string): void;
  rows(): string[][];
}

export function sheetCollector(): SheetCollector {
  const byRow = new Map<number, string[]>();
  let cells = 0;
  return {
    set(row, column, text) {
      if (row < 0 || column < 0) return;
      if (column >= LIMITS.columns) {
        throw new SpreadsheetError(
          `A sheet uses more than ${LIMITS.columns} columns. Delete the unused ones and try again.`,
        );
      }
      let cellsOfRow = byRow.get(row);
      if (!cellsOfRow) {
        if (byRow.size >= LIMITS.rows) {
          throw new SpreadsheetError(
            `A sheet has more than ${LIMITS.rows.toLocaleString("en-US")} rows. Split it into smaller files.`,
          );
        }
        cellsOfRow = [];
        byRow.set(row, cellsOfRow);
      }
      if (++cells > LIMITS.cells) throw new SpreadsheetError("A sheet has too many cells.");
      cellsOfRow[column] = text;
    },
    rows() {
      return [...byRow.entries()]
        .sort(([a], [b]) => a - b)
        .map(([, cellsOfRow]) => Array.from(cellsOfRow, (text) => text ?? ""));
    },
  };
}
