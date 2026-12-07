/**
 * The label's name, edited in place in the header.
 *
 * Looks like a heading until hovered or focused, with a pencil to say it can be
 * edited (it used to give no hint at all). Enter keeps the new name and leaves
 * the field; Escape puts back the name it had when the field was entered, then
 * leaves -- the usual contract for an in-place rename.
 */

import { useRef } from "react";

import type { EditorAction } from "../editor/store.ts";

interface Props {
  name: string;
  dispatch: (action: EditorAction) => void;
}

/** What a key does in the name field: keep and leave, revert and leave, or nothing. */
export function nameKeyAction(key: string): "commit" | "revert" | null {
  if (key === "Enter") return "commit";
  if (key === "Escape") return "revert";
  return null;
}

export function DocNameField({ name, dispatch }: Props) {
  const nameAtFocus = useRef(name);

  return (
    <input
      className="doc-name"
      value={name}
      title="Rename this label (Enter to keep, Escape to cancel)"
      // One visit to the field is one undo step, not one per character.
      onFocus={() => {
        nameAtFocus.current = name;
        dispatch({ type: "beginGesture" });
      }}
      onChange={(event) => dispatch({ type: "rename", name: event.target.value, transient: true })}
      onKeyDown={(event) => {
        const action = nameKeyAction(event.key);
        if (!action) return;
        event.preventDefault();
        // The visit was one undo step (see onFocus), so undoing it is exactly
        // "put the old name back" -- without leaving an empty step behind.
        if (action === "revert" && name !== nameAtFocus.current) dispatch({ type: "undo" });
        event.currentTarget.blur();
      }}
      aria-label="Label name"
    />
  );
}
