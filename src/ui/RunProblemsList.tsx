/**
 * The one list of a merge run's problems (see editor/runProblems.ts), shown
 * the same way in the Data tab, the export dialog and the print confirmation:
 * records that will not print at all first, then records that print but
 * probably not as meant, each with a link to its row in the Data tab.
 */

import { useMemo } from "react";

import type { LabelDocument } from "../core/document.ts";
import type { Dataset, RecordProblem } from "../core/merge.ts";
import {
  blockingSummary,
  runProblems,
  softSummary,
  type RunProblems,
} from "../editor/runProblems.ts";
import { rich, useT } from "../i18n/react.ts";
import { measureContext } from "./textMeasure.ts";

const SHOWN = 5;

/** The run's problems, measured in the browser's own fonts. */
export function measuredRunProblems(doc: LabelDocument, dataset: Dataset): RunProblems {
  return runProblems(doc, dataset, measureContext());
}

export function useRunProblems(doc: LabelDocument, dataset: Dataset): RunProblems {
  return useMemo(() => measuredRunProblems(doc, dataset), [doc, dataset]);
}

interface Props {
  problems: RunProblems;
  /** Show the record in the Data tab. Omit to list rows without links. */
  onJumpToRow?: (row: number) => void;
}

function Rows({
  problems,
  onJumpToRow,
}: {
  problems: readonly RecordProblem[];
  onJumpToRow?: (row: number) => void;
}) {
  const t = useT();
  return (
    <>
      <ul>
        {problems.slice(0, SHOWN).map((problem, i) => (
          <li key={i}>
            {rich(t("data.problems.row", { row: problem.row + 1, message: problem.message }), {
              row: (text) =>
                onJumpToRow ? (
                  <button type="button" onClick={() => onJumpToRow(problem.row)}>
                    {text}
                  </button>
                ) : (
                  text
                ),
            })}
          </li>
        ))}
      </ul>
      {problems.length > SHOWN && (
        <p>{t("data.problems.more", { count: problems.length - SHOWN })}</p>
      )}
    </>
  );
}

export function RunProblemsList({ problems, onJumpToRow }: Props) {
  const blocking = blockingSummary(problems);
  const soft = softSummary(problems);
  if (!blocking && !soft) return null;
  return (
    <div className="run-problems">
      {blocking && (
        <div className="warning run-problems-blocking">
          <strong>{blocking}</strong>
          <Rows problems={problems.blocking} onJumpToRow={onJumpToRow} />
        </div>
      )}
      {soft && (
        <div className="fit-warning record-warnings">
          <p>
            <strong>{soft}</strong>
          </p>
          <Rows problems={problems.soft} onJumpToRow={onJumpToRow} />
        </div>
      )}
    </div>
  );
}
