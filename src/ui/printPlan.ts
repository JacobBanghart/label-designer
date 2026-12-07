/**
 * What one click on Print will do, worked out before anything prints: which
 * records go, whether to ask first, and what the question says.
 *
 * It asks whenever anything is known to be wrong -- a merge run's rows (the
 * same list the Data tab and the export dialog show), or the label's own
 * elements -- and otherwise only for a run too big to take back. When some
 * rows cannot print, it offers the valid ones and says which it skips, exactly
 * as the export dialog does.
 */

import type { LabelProblem } from "../editor/labelProblems.ts";
import { hasProblems, runGoLabel, skippedNote, type RunProblems } from "../editor/runProblems.ts";
import { needsPrintConfirm, printConfirm, printTotal, type PrintRun } from "./printMessages.ts";

export interface PrintPlanInput {
  /** The merge run's problems, or null when this is not a merge run. */
  run: RunProblems | null;
  /** The label's own problems (see editor/labelProblems.ts). */
  label: readonly LabelProblem[];
  copies: number;
}

export interface PrintPlan {
  /** Whether to ask before printing. */
  ask: boolean;
  title: string;
  detail?: string;
  /** The go-ahead button, or null when nothing can print. */
  go: string | null;
  /** Dataset rows to print, valid ones only; null without a merge run. */
  rows: readonly number[] | null;
  /** What going ahead leaves out, e.g. "Skips row 3, so 9 labels instead of 10." */
  note: string | null;
  /** What actually prints, for the progress and success messages. */
  run: PrintRun;
}

export function printPlan({ run, label, copies }: PrintPlanInput): PrintPlan {
  const rows = run ? run.validRows : null;
  const effective: PrintRun = { records: Math.max(1, rows?.length ?? 1), copies };
  const problems = label.length > 0 || (run !== null && hasProblems(run));

  if (label.some((p) => p.blocking) || (rows !== null && rows.length === 0)) {
    return {
      ask: true,
      title: !run
        ? "This label can’t print"
        : run.total === 1
          ? "This record can’t print"
          : "Nothing to print",
      go: null,
      rows: [],
      note: null,
      run: { records: 0, copies },
    };
  }

  const total = printTotal(effective);
  const skipping = run !== null && run.blockedRows.length > 0;
  const soft = label.length > 0 || (run?.soft.length ?? 0) > 0;
  const base = total > 1 ? `Print ${total}` : "Print";
  return {
    ask: problems || needsPrintConfirm(effective),
    title: total > 1 ? `Print ${total} labels?` : run ? "Print this record?" : "Print this label?",
    detail: total > 1 && !skipping ? printConfirm(effective).detail : undefined,
    go: skipping ? runGoLabel(run, "Print") : soft ? `${base} anyway` : base,
    rows,
    note: run ? skippedNote(run) : null,
    run: effective,
  };
}
