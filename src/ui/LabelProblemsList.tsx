/**
 * The label's own problems (editor/labelProblems.ts) in the print
 * confirmation, each with the fix the canvas and inspector offer for it and a
 * Select to go and look. The list is live: applying a fix takes its line away.
 */

import type { LabelFix, LabelProblem } from "../editor/labelProblems.ts";

interface Props {
  problems: readonly LabelProblem[];
  onFix: (problem: LabelProblem, fix: LabelFix) => void;
  /** Select the elements on the canvas (closing the dialog). */
  onSelect: (ids: readonly string[]) => void;
}

function Item({ problem, onFix, onSelect }: { problem: LabelProblem } & Omit<Props, "problems">) {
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
          {problem.ids.length > 1 ? "Select them" : "Select"}
        </button>
      </span>
    </li>
  );
}

export function LabelProblemsList({ problems, onFix, onSelect }: Props) {
  const blocking = problems.filter((p) => p.blocking);
  const soft = problems.filter((p) => !p.blocking);
  if (problems.length === 0) return null;
  return (
    <div className="run-problems label-problems">
      {blocking.length > 0 && (
        <div className="warning run-problems-blocking">
          <strong>
            {blocking.length === 1
              ? "A barcode would come out blank, so this label won’t print."
              : `${blocking.length} barcodes would come out blank, so this label won’t print.`}
          </strong>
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
            <strong>
              {soft.length === 1
                ? "Something on this label won’t print as it looks."
                : `${soft.length} things on this label won’t print as they look.`}
            </strong>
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
