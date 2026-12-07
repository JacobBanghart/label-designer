/**
 * Records that will print, but probably not as intended -- an empty bound
 * field, or bound text cut off by its box. Listed in the print and export
 * run dialogs with the same jump-to-row links as barcode errors, so the user
 * can fix a row or go ahead knowingly.
 */

import type { LabelDocument } from "../core/document.ts";
import { datasetWarnings, type Dataset, type RecordProblem } from "../core/merge.ts";
import { measureContext } from "./textMeasure.ts";

const SHOWN = 5;

/** The warnings for `dataset`, measured in the browser's own fonts. */
export function recordWarnings(doc: LabelDocument, dataset: Dataset): RecordProblem[] {
  return datasetWarnings(doc, dataset, measureContext());
}

export function recordWarningSummary(problems: readonly RecordProblem[], total: number): string {
  const rows = new Set(problems.map((p) => p.row)).size;
  return rows === 1 && total === 1
    ? "This record may not print as intended."
    : `${rows} of ${total} records may not print as intended.`;
}

interface Props {
  problems: readonly RecordProblem[];
  total: number;
  /** Show the record in the Data tab. Omit to list rows without links. */
  onJumpToRow?: (row: number) => void;
}

export function RecordWarnings({ problems, total, onJumpToRow }: Props) {
  if (problems.length === 0) return null;
  return (
    <div className="fit-warning record-warnings">
      <p>
        <strong>{recordWarningSummary(problems, total)}</strong>
      </p>
      <ul>
        {problems.slice(0, SHOWN).map((problem, i) => (
          <li key={i}>
            {onJumpToRow ? (
              <button type="button" onClick={() => onJumpToRow(problem.row)}>
                Row {problem.row + 1}
              </button>
            ) : (
              `Row ${problem.row + 1}`
            )}
            : {problem.message}
          </li>
        ))}
      </ul>
      {problems.length > SHOWN && <p>…and {problems.length - SHOWN} more.</p>}
    </div>
  );
}
