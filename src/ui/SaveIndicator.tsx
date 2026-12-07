/**
 * "Saved locally" beside the label name, and Ctrl/Cmd+S.
 *
 * Saving is automatic (see useAutosave), which left it invisible: nothing on
 * screen said work was being kept, so people went looking for a Save button
 * and pressed Ctrl+S to no effect. This shows what the autosaver is doing, and
 * makes Ctrl+S save now and say so -- never the browser's "save page" dialog.
 */

import { useCallback, useEffect, useState } from "react";

import type { LabelDocument } from "../core/document.ts";

export type SaveState = "saved" | "saving" | "error";

export function saveState(
  doc: LabelDocument,
  savedDoc: LabelDocument,
  error: string | null,
): SaveState {
  if (error) return "error";
  // Documents are immutable, so "the one last written" is an identity check.
  return doc === savedDoc ? "saved" : "saving";
}

/** How long "Saved" stays emphasised after Ctrl+S. */
const FLASH_MS = 1500;

export interface SaveStatus {
  state: SaveState;
  flashing: boolean;
  /** Call with each document the autosaver actually wrote. */
  markSaved: (doc: LabelDocument) => void;
  /** Emphasise "Saved" for a moment, to answer an explicit save. */
  flash: () => void;
}

/** Track what has been written, against the open document. */
export function useSaveStatus(doc: LabelDocument, error: string | null): SaveStatus {
  const [savedDoc, setSavedDoc] = useState(doc);
  const [flashing, setFlashing] = useState(false);

  // A label just opened came out of storage, so it is saved as it stands.
  // Adjusting state during render, React's documented pattern for this.
  if (savedDoc.id !== doc.id) setSavedDoc(doc);

  const markSaved = useCallback((written: LabelDocument) => setSavedDoc(written), []);
  const flash = useCallback(() => setFlashing(true), []);

  useEffect(() => {
    if (!flashing) return;
    const timer = setTimeout(() => setFlashing(false), FLASH_MS);
    return () => clearTimeout(timer);
  }, [flashing]);

  // Nothing to flash once there are new unsaved edits.
  const state = saveState(doc, savedDoc, error);
  return { state, flashing: flashing && state === "saved", markSaved, flash };
}

/**
 * Ctrl/Cmd+S saves now. `flush` is the autosaver's: false means the write
 * failed, and that error is already being shown.
 */
export function useSaveShortcut(flush: () => boolean, onSaved: () => void): void {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "s") return;
      // Even from a text field: there is nothing else Ctrl+S should do here.
      event.preventDefault();
      if (flush()) onSaved();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [flush, onSaved]);
}

const TEXT: Record<SaveState, string> = {
  saved: "Saved locally",
  saving: "Saving…",
  error: "Not saved",
};

export function SaveIndicator({ state, flashing }: Pick<SaveStatus, "state" | "flashing">) {
  return (
    <span
      className={`save-indicator ${state}${flashing ? " flash" : ""}`}
      title={
        state === "error"
          ? "This label could not be saved. See the message below the label."
          : "Labels save automatically in this browser. Ctrl+S saves now."
      }
    >
      {flashing ? "Saved" : TEXT[state]}
      {/*
        Only the moments worth hearing are announced: a Ctrl+S confirmation and
        a failure. "Saving..." on every keystroke would drown everything else.
      */}
      <span className="visually-hidden" role="status">
        {flashing ? "Saved" : state === "error" ? "Not saved" : ""}
      </span>
    </span>
  );
}
