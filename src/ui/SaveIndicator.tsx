/**
 * "Saved locally" beside the label name, and Ctrl/Cmd+S.
 *
 * Saving is automatic (see useAutosave), which left it invisible: nothing on
 * screen said work was being kept, so people went looking for a Save button
 * and pressed Ctrl+S to no effect. This shows what the autosaver is doing, and
 * makes Ctrl+S save now and say so -- never the browser's "save page" dialog.
 */

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";

import type { LabelDocument } from "../core/document.ts";
import { placeMenu } from "./menuPlacement.ts";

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

/**
 * What "Saved locally" means, in the popover its button opens. "Locally" was
 * vague: the work is in this browser and nowhere else, which matters the day
 * someone clears site data or moves to another computer.
 */
export function saveHelp(state: SaveState): { title: string; body: string } {
  if (state === "error") {
    return {
      title: "Not saved",
      body: "This label could not be saved in this browser. See the message below the label. Export JSON to keep a copy now.",
    };
  }
  return {
    title: "Saved in this browser only",
    body: "Labels save automatically, in this browser on this device. Export JSON to back up this label or move it to another device; Import opens it again.",
  };
}

interface Props extends Pick<SaveStatus, "state" | "flashing"> {
  /** Download the open label as a .json design file. */
  onExportJson: () => void;
}

export function SaveIndicator({ state, flashing, onExportJson }: Props) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const help = saveHelp(state);

  // Placed like a menu, clamped to the screen (see menuPlacement.ts).
  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    const place = () => {
      const button = buttonRef.current;
      const panel = panelRef.current;
      if (!button || !panel) return;
      const placed = placeMenu(
        button.getBoundingClientRect(),
        { width: panel.offsetWidth, height: panel.scrollHeight },
        { width: window.innerWidth, height: window.innerHeight },
      );
      setPosition({ position: "fixed", left: placed.left, top: placed.top });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <div
      ref={ref}
      className={`save-indicator ${state}${flashing ? " flash" : ""}`}
      onKeyDown={(event) => {
        if (!open) return;
        // Kept from the editor's shortcuts, which would deselect on Escape.
        if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
        if (event.key === "Escape") {
          event.preventDefault();
          close();
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="save-indicator-button"
        aria-expanded={open}
        aria-haspopup="dialog"
        title={`${help.title}. Export JSON to back up or move to another device.`}
        onClick={() => setOpen((value) => !value)}
      >
        {flashing ? "Saved" : TEXT[state]}
      </button>
      {/*
        Only the moments worth hearing are announced: a Ctrl+S confirmation and
        a failure. "Saving..." on every keystroke would drown everything else.
      */}
      <span className="visually-hidden" role="status">
        {flashing ? "Saved" : state === "error" ? "Not saved" : ""}
      </span>
      {open && (
        <div
          ref={panelRef}
          className="save-help"
          role="dialog"
          aria-labelledby={titleId}
          style={position ?? { visibility: "hidden" }}
        >
          <div className="print-tips-head">
            <h2 id={titleId}>{help.title}</h2>
            <button type="button" aria-label="Close" onClick={close}>
              ×
            </button>
          </div>
          <p>{help.body}</p>
          <div className="save-help-actions">
            <button
              type="button"
              onClick={() => {
                onExportJson();
                close();
              }}
            >
              Export JSON
            </button>
            <span className="hint">
              <kbd>Ctrl</kbd>+<kbd>S</kbd> saves now.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
