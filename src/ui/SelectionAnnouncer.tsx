/**
 * Says what is selected, for screen readers: "Text 'Widget', 2 of 5".
 *
 * The canvas is a bitmap, so this live region is the only way a screen-reader
 * user learns what Tab, a click, or Bring forward just did. It speaks when the
 * selection changes or the selected element moves in paint order -- not on
 * every edit, or typing into the inspector would be read back keystroke by
 * keystroke. A change of what the element IS (a Code 128 switched to EAN-13)
 * is spoken too, or the last announcement goes on naming the old type.
 */

import { useEffect, useRef, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import { describeSelection, elementIdentity } from "../editor/keyboardSelection.ts";

interface Props {
  doc: LabelDocument;
  selectedIds: readonly string[];
}

export function SelectionAnnouncer({ doc, selectedIds }: Props) {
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
  const describe = useRef<() => string>(() => "");
  describe.current = () => describeSelection(doc, selectedIds);

  useEffect(() => {
    if (key === lastKey.current) return;
    lastKey.current = key;
    setMessage(describe.current());
  }, [key]);

  return (
    <div className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
      {message}
    </div>
  );
}
