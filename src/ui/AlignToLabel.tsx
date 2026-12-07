/**
 * One-click placement on the label: centre the selection across or down it,
 * or push it against an edge of the safe area (1/16 in clear of the die-cut,
 * and inside the circle on round stock -- see labelSafeArea). Works for one
 * element as well as several, which move together as a group.
 */

import { useId } from "react";

import type { AlignEdge } from "../editor/align.ts";
import type { EditorAction } from "../editor/store.ts";

interface Choice {
  edge: AlignEdge;
  label: string;
  /** Icon path in a 16x16 box: the edge or centre line, and a block. */
  path: string;
}

const CHOICES: readonly Choice[] = [
  { edge: "left", label: "Left edge", path: "M2 2v12 M5 5h7v6H5z" },
  { edge: "centreX", label: "Centre across", path: "M8 1v14 M4 5h8v6H4z" },
  { edge: "right", label: "Right edge", path: "M14 2v12 M4 5h7v6H4z" },
  { edge: "top", label: "Top edge", path: "M2 2h12 M5 5h6v7H5z" },
  { edge: "centreY", label: "Centre down", path: "M1 8h14 M5 4h6v8H5z" },
  { edge: "bottom", label: "Bottom edge", path: "M2 14h12 M5 4h6v7H5z" },
];

interface Props {
  dispatch: (action: EditorAction) => void;
  /** "the element" or "the selection", for the button names. */
  subject?: string;
}

export function AlignToLabel({ dispatch, subject = "the element" }: Props) {
  const heading = useId();
  return (
    <div className="field" role="group" aria-labelledby={heading}>
      <span id={heading}>Place on label</span>
      <div className="segmented align-to-label">
        {CHOICES.map(({ edge, label, path }) => {
          const centre = edge === "centreX" || edge === "centreY";
          const name = centre
            ? `Centre ${subject} ${edge === "centreX" ? "horizontally" : "vertically"} on the label`
            : `Move ${subject} to the label's ${label.toLowerCase()}`;
          return (
            <button
              key={edge}
              type="button"
              aria-label={name}
              title={centre ? label : `${label} (keeps 1/16 in clear)`}
              onClick={() => dispatch({ type: "alignToLabel", edge })}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <path
                  d={path}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          );
        })}
      </div>
    </div>
  );
}
