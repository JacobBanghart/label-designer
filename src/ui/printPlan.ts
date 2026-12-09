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
import { t } from "../i18n/index.ts";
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
        ? t("print.plan.labelCantPrint")
        : run.total === 1
          ? t("print.plan.recordCantPrint")
          : t("print.plan.nothing"),
      go: null,
      rows: [],
      note: null,
      run: { records: 0, copies },
    };
  }

  const total = printTotal(effective);
  const skipping = run !== null && run.blockedRows.length > 0;
  const soft = label.length > 0 || (run?.soft.length ?? 0) > 0;
  const go =
    total > 1
      ? soft
        ? t("print.plan.goCountAnyway", { count: total })
        : t("print.confirm.go", { count: total })
      : soft
        ? t("print.plan.goAnyway")
        : t("print.button");
  return {
    ask: problems || needsPrintConfirm(effective),
    title:
      total > 1
        ? t("print.confirm.title", { count: total })
        : run
          ? t("print.plan.thisRecord")
          : t("print.plan.thisLabel"),
    detail: total > 1 && !skipping ? printConfirm(effective).detail : undefined,
    go: skipping ? runGoLabel(run, "Print") : go,
    rows,
    note: run ? skippedNote(run) : null,
    run: effective,
  };
}
