/**
 * One-click placement on the label: centre the selection across or down it,
 * or push it against an edge of the safe area (1/16 in clear of the die-cut,
 * and inside the circle on round stock -- see labelSafeArea). Works for one
 * element as well as several, which move together as a group.
 */

import { useId } from "react";

import type { AlignEdge } from "../editor/align.ts";
import type { EditorAction } from "../editor/store.ts";
import type { MessageId } from "../i18n/index.ts";
import { useT } from "../i18n/react.ts";

interface Choice {
  edge: AlignEdge;
  /** The button's short name, shown as its tooltip. */
  label: MessageId;
  /** Its accessible name, a whole sentence per subject. */
  name: MessageId;
  /** Icon path in a 16x16 box: the edge or centre line, and a block. */
  path: string;
}

const CHOICES: readonly Choice[] = [
  {
    edge: "left",
    label: "inspector.place.left",
    name: "inspector.place.leftName",
    path: "M2 2v12 M5 5h7v6H5z",
  },
  {
    edge: "centreX",
    label: "inspector.place.centreX",
    name: "inspector.place.centreXName",
    path: "M8 1v14 M4 5h8v6H4z",
  },
  {
    edge: "right",
    label: "inspector.place.right",
    name: "inspector.place.rightName",
    path: "M14 2v12 M4 5h7v6H4z",
  },
  {
    edge: "top",
    label: "inspector.place.top",
    name: "inspector.place.topName",
    path: "M2 2h12 M5 5h6v7H5z",
  },
  {
    edge: "centreY",
    label: "inspector.place.centreY",
    name: "inspector.place.centreYName",
    path: "M1 8h14 M5 4h6v8H5z",
  },
  {
    edge: "bottom",
    label: "inspector.place.bottom",
    name: "inspector.place.bottomName",
    path: "M2 14h12 M5 4h6v7H5z",
  },
];

interface Props {
  dispatch: (action: EditorAction) => void;
  /** What the buttons move, for their names: one element or the selection. */
  subject?: "element" | "selection";
}

export function AlignToLabel({ dispatch, subject = "element" }: Props) {
  const heading = useId();
  const t = useT();
  return (
    <div className="field" role="group" aria-labelledby={heading}>
      <span id={heading}>{t("inspector.place.heading")}</span>
      <div className="segmented align-to-label">
        {CHOICES.map(({ edge, label, name, path }) => {
          const centre = edge === "centreX" || edge === "centreY";
          return (
            <button
              key={edge}
              type="button"
              aria-label={t(name, { subject })}
              title={centre ? t(label) : t("inspector.place.edgeTitle", { edge: t(label) })}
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
