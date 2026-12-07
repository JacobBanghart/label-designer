/**
 * Ctrl/Cmd+Z for a deleted label, as for a deleted element.
 *
 * Deleting a label offered Undo only in its notice; Ctrl+Z then undid the last
 * edit to whatever label was open instead, which is not what was just done.
 * Now the delete is the thing Ctrl+Z undoes -- until anything else happens to
 * the open label, at which point Ctrl+Z goes back to undoing edits.
 *
 * Free of React and the DOM so it is tested on its own.
 */

export interface LabelUndo<Doc> {
  /** A label was just deleted; `undo` puts it back. `docAfter` is what is open now. */
  arm: (undo: () => void, docAfter: Doc) => void;
  /**
   * The undo to run for Ctrl+Z, or null if Ctrl+Z means "undo the last edit".
   * Taking it disarms it, so it runs once.
   */
  take: (openDoc: Doc) => (() => void) | null;
  /** Run the armed undo, once, whatever is open: the notice's Undo button. */
  run: () => void;
  /** Forget it (the label came back another way). */
  clear: () => void;
  armed: () => boolean;
}

export function createLabelUndo<Doc>(): LabelUndo<Doc> {
  let pending: { undo: () => void; docAfter: Doc } | null = null;
  return {
    arm(undo, docAfter) {
      pending = { undo, docAfter };
    },
    take(openDoc) {
      if (!pending) return null;
      const { undo, docAfter } = pending;
      pending = null;
      // Documents are immutable: a different one open means an edit, or a
      // switch, came after the delete -- Ctrl+Z is about that now.
      return openDoc === docAfter ? undo : null;
    },
    run() {
      const undo = pending?.undo;
      pending = null;
      undo?.();
    },
    clear() {
      pending = null;
    },
    armed() {
      return pending !== null;
    },
  };
}

/** Whether a key event is for a text field, where Ctrl+Z undoes typing. */
export function isTextEntryTarget(target: EventTarget | null): boolean {
  const el = target as { tagName?: string; isContentEditable?: boolean } | null;
  if (!el) return false;
  return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName ?? "") || el.isContentEditable === true;
}

/** Ctrl/Cmd+Z without Shift. */
export function isUndoKey(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): boolean {
  return (
    (event.ctrlKey || event.metaKey) &&
    !event.shiftKey &&
    !event.altKey &&
    event.key.toLowerCase() === "z"
  );
}
