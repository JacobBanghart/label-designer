/**
 * Says what is selected, for screen readers: "Text 'Widget', 2 of 5", and
 * what a delete, undo or redo just did: "Deleted Text 'Widget'", "Undone".
 *
 * The canvas is a bitmap, so this live region is the only way a screen-reader
 * user learns what Tab, a click, Bring forward, Delete or Ctrl+Z just did. It
 * speaks when the selection changes or the selected element moves in paint
 * order -- not on every edit, or typing into the inspector would be read back
 * keystroke by keystroke. A change of what the element IS (a Code 128
 * switched to EAN-13) is spoken too, or the last announcement goes on naming
 * the old type. Deletes, undos and redos are worded in changeAnnouncement.ts.
 */

import { useEffect, useRef, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import { describeChange, type EditorSnapshot } from "../editor/changeAnnouncement.ts";
import type { History } from "../editor/history.ts";
import { describeSelection, elementIdentity } from "../editor/keyboardSelection.ts";
import { t } from "../i18n/index.ts";

interface Props {
  /** The document as shown (merge values resolved), for describing the selection. */
  doc: LabelDocument;
  selectedIds: readonly string[];
  /** The editor's history, for deletes, undos and redos. */
  history: History<LabelDocument>;
}

export function SelectionAnnouncer({ doc, selectedIds, history }: Props) {
  const [message, setMessage] = useState("");

  // What should trigger a fresh announcement: the selection, where it sits,
  // and what kind of thing each selected element is.
  const key = `${selectedIds.join()}|${selectedIds
    .map((id) => {
      const index = doc.elements.findIndex((el) => el.id === id);
      const element = doc.elements[index];
      return element ? `${index}:${elementIdentity(element)}` : "-1";
    })
    .join()}`;
  // Seeded with the first key, so there is nothing to say on load.
  const lastKey = useRef(key);
  const last = useRef<EditorSnapshot>({ history, selectedIds });
  const describe = useRef<() => string>(() => "");
  describe.current = () => describeSelection(doc, selectedIds);

  useEffect(() => {
    const change = describeChange(last.current, { history, selectedIds });
    last.current = { history, selectedIds };
    const moved = key !== lastKey.current;
    lastKey.current = key;
    if (!change && !moved) return;
    const text = !change
      ? describe.current()
      : moved && selectedIds.length > 0
        ? t("canvas.change.withSelection", { change, selection: describe.current() })
        : change;
    // The same words twice ("Undone", "Undone") must still be heard: a live
    // region only speaks when its text changes.
    setMessage((previous) => (previous === text ? `${text} ` : text));
  }, [key, history, selectedIds]);

  return (
    <div className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
      {message}
    </div>
  );
}
