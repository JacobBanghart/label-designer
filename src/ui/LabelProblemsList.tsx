/**
 * The label's own problems (editor/labelProblems.ts) in the print
 * confirmation, each with the fix the canvas and inspector offer for it and a
 * Select to go and look. The list is live: applying a fix takes its line away.
 */

import type { LabelFix, LabelProblem } from "../editor/labelProblems.ts";
import { useT } from "../i18n/react.ts";

interface Props {
  problems: readonly LabelProblem[];
  onFix: (problem: LabelProblem, fix: LabelFix) => void;
  /** Select the elements on the canvas (closing the dialog). */
  onSelect: (ids: readonly string[]) => void;
}

function Item({ problem, onFix, onSelect }: { problem: LabelProblem } & Omit<Props, "problems">) {
  const t = useT();
  return (
    <li>
      <span>{problem.message}</span>{" "}
      <span className="label-problem-actions">
        {problem.fix && (
          <button type="button" onClick={() => onFix(problem, problem.fix!)}>
            {problem.fix.label}
          </button>
        )}
        <button type="button" onClick={() => onSelect(problem.ids)}>
          {problem.ids.length > 1
            ? t("inspector.problems.selectThem")
            : t("inspector.problems.select")}
        </button>
      </span>
    </li>
  );
}

export function LabelProblemsList({ problems, onFix, onSelect }: Props) {
  const blocking = problems.filter((p) => p.blocking);
  const soft = problems.filter((p) => !p.blocking);
  const t = useT();
  if (problems.length === 0) return null;
  return (
    <div className="run-problems label-problems">
      {blocking.length > 0 && (
        <div className="warning run-problems-blocking">
          <strong>{t("inspector.problems.blocking", { count: blocking.length })}</strong>
          <ul>
            {blocking.map((problem) => (
              <Item key={problem.ids.join()} problem={problem} onFix={onFix} onSelect={onSelect} />
            ))}
          </ul>
        </div>
      )}
      {soft.length > 0 && (
        <div className="fit-warning record-warnings">
          <p>
            <strong>{t("inspector.problems.soft")}</strong>
          </p>
          <ul>
            {soft.map((problem) => (
              <Item
                key={`${problem.kind}:${problem.ids.join()}`}
                problem={problem}
                onFix={onFix}
                onSelect={onSelect}
              />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
