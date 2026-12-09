/**
 * A labelled row of buttons in the inspector: Align, Quick rotate, Fill, and
 * the like.
 *
 * The caption above a row of buttons is only text to a screen reader, so a
 * button that says "Left" or "90°" arrived without saying what it sets. A
 * group named by the caption is announced on the way in ("Align, group"),
 * which is what AlignToLabel already did by hand.
 */

import { useId, type ReactNode } from "react";

interface Props {
  label: ReactNode;
  children: ReactNode;
}

export function FieldGroup({ label, children }: Props) {
  const id = useId();
  return (
    <div className="field" role="group" aria-labelledby={id}>
      <span id={id}>{label}</span>
      {children}
    </div>
  );
}
