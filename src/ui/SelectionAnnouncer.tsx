/**
 * Says what is selected, for screen readers: "Text 'Widget', 2 of 5".
 *
 * The canvas is a bitmap, so this live region is the only way a screen-reader
 * user learns what Tab, a click, or Bring forward just did. It speaks when the
 * selection changes or the selected element moves in paint order -- not on
 * every edit, or typing into the inspector would be read back keystroke by
 * keystroke.
 */

import { useEffect, useRef, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import { describeSelection } from "../editor/keyboardSelection.ts";

interface Props {
  doc: LabelDocument;
  selectedIds: readonly string[];
}

export function SelectionAnnouncer({ doc, selectedIds }: Props) {
  const [message, setMessage] = useState("");

  // What should trigger a fresh announcement: the selection, and where it sits.
  const key = `${selectedIds.join()}|${selectedIds
    .map((id) => doc.elements.findIndex((el) => el.id === id))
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
