/**
 * "Saved on this device" beside the label name, and Ctrl/Cmd+S.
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

import { CLOUD_SERVICES } from "../cloud/services.ts";
import type { LabelDocument } from "../core/document.ts";
import { t, type MessageId } from "../i18n/index.ts";
import { rich, useLocale, useT } from "../i18n/react.ts";
import { browserFamily } from "../site/telemetry.ts";
import { cloudServiceNames } from "./useCloudSync.ts";
import type { FolderSync } from "./useFolderSync.ts";
import { placeMenu } from "./menuPlacement.ts";

/** Safari deletes a site's storage after 7 days of use without a visit to it. */
const IS_SAFARI =
  typeof navigator !== "undefined" && browserFamily(navigator.userAgent) === "safari";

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

const TEXT: Record<SaveState, MessageId> = {
  saved: "canvas.save.saved",
  saving: "canvas.save.saving",
  error: "canvas.save.error",
};

/**
 * What that means, in the popover its button opens: the work is in this
 * browser and nowhere else. People need to know both halves, that it is still
 * here tomorrow, and that clearing site data or changing computers loses it.
 */
export function saveHelp(state: SaveState): { title: string; body: string } {
  if (state === "error") {
    return { title: t("canvas.save.errorTitle"), body: t("canvas.save.errorBody") };
  }
  return { title: t("canvas.save.savedTitle"), body: t("canvas.save.savedBody") };
}

interface Props extends Pick<SaveStatus, "state" | "flashing"> {
  /** Download the open label as a .json design file. */
  onExportJson: () => void;
  /** Saving to a folder too; null where the browser can't. */
  folder?: FolderSync | null;
}

const SIZERS: readonly MessageId[] = [
  "canvas.save.saved",
  "canvas.save.saving",
  "canvas.save.error",
  "canvas.save.flash",
];

export function SaveIndicator({ state, flashing, onExportJson, folder = null }: Props) {
  const t = useT();
  const locale = useLocale();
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
      onBlur={(event) => {
        // Tabbing past it closes it: left open, it covered what focus moved on to.
        const next = event.relatedTarget as Node | null;
        if (open && next && !event.currentTarget.contains(next)) setOpen(false);
      }}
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
        title={t("canvas.save.buttonTitle", { title: help.title })}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{flashing ? t("canvas.save.flash") : t(TEXT[state])}</span>
        {/*
          Every state's text, invisible in the same grid cell, so the button
          is as wide as the longest in any language and the header never
          shifts when "Saving…" replaces it.
        */}
        {SIZERS.map((id) => (
          <span key={id} className="save-indicator-sizer" aria-hidden="true">
            {t(id)}
          </span>
        ))}
      </button>
      {/*
        Only the moments worth hearing are announced: a Ctrl+S confirmation and
        a failure. "Saving..." on every keystroke would drown everything else.
      */}
      <span className="visually-hidden" role="status">
        {flashing ? t("canvas.save.flash") : state === "error" ? t("canvas.save.error") : ""}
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
            <button type="button" aria-label={t("canvas.save.close")} onClick={close}>
              ×
            </button>
          </div>
          <p>
            {state !== "error" && folder?.folder && folder.state === "on"
              ? t("canvas.save.folderBody", { folder: folder.folder })
              : help.body}
          </p>
          {folder?.folder && folder.state === "paused" && (
            <p>{t("library.folder.paused", { folder: folder.folder })}</p>
          )}
          {folder?.problem && <p>{folder.problem}</p>}
          {folder && folder.folder === null && <p>{t("canvas.save.folder")}</p>}
          {CLOUD_SERVICES.length > 0 && (
            <p>{t("canvas.save.cloud", { services: cloudServiceNames(CLOUD_SERVICES, locale) })}</p>
          )}
          {state !== "error" && IS_SAFARI && <p>{t("canvas.save.safari")}</p>}
          <div className="save-help-actions">
            <button
              type="button"
              onClick={() => {
                onExportJson();
                close();
              }}
            >
              {t("canvas.save.exportJson")}
            </button>
            <span className="hint">
              {rich(t("canvas.save.shortcut"), { key: (text) => <kbd>{text}</kbd> })}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
