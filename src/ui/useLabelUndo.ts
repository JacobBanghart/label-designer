/**
 * Ctrl/Cmd+Z puts back a label just deleted (see labelUndo.ts).
 *
 * Listens in the capture phase so it is asked before the editor's own undo,
 * and only claims the key while the delete is still the last thing done.
 */

import { useEffect, useState, type RefObject } from "react";

import type { LabelDocument } from "../core/document.ts";
import { createLabelUndo, isTextEntryTarget, isUndoKey, type LabelUndo } from "./labelUndo.ts";

export function useLabelUndo(
  docRef: RefObject<LabelDocument>,
  dismissNotice: () => void,
): LabelUndo<LabelDocument> {
  const [labelUndo] = useState(() => createLabelUndo<LabelDocument>());

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // In a text field Ctrl+Z undoes typing, as everywhere else.
      if (!isUndoKey(event) || isTextEntryTarget(event.target)) return;
      const undo = labelUndo.take(docRef.current);
      if (!undo) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      // Its notice offered the same Undo; it has been taken now.
      dismissNotice();
      undo();
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [labelUndo, docRef, dismissNotice]);

  return labelUndo;
}
