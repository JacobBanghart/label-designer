/**
 * Opens the files dropped on the landing page (src/storage/handoff.ts), one at
 * a time, each on a label of its own: whoever dropped them there has not seen
 * which label the editor has open, so nothing may land on that one unless it
 * is blank.
 */

import { useEffect, useRef, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import { documentGeometry, documentSheet } from "../core/label.ts";
import { importKind } from "../editor/importKind.ts";
import { isPdfFile } from "../editor/importPdf.ts";
import { createBlankLike, createDocument } from "../editor/operations.ts";
import { HANDOFF_HASH, takeFiles } from "../storage/handoff.ts";
import { isReceiptDoc } from "./printerStats.ts";

/** A label narrower than this is no use for a shipping label. */
const SHIPPING_MIN_SIDE_IN = 3;

/** Whether a shipping label fits on `doc`'s stock: not a small label, a sheet of them, or a receipt. */
function takesShippingLabel(doc: LabelDocument): boolean {
  if (documentSheet(doc) || isReceiptDoc(doc)) return false;
  const { widthIn, heightIn, shape } = documentGeometry(doc);
  return shape === "rect" && Math.min(widthIn, heightIn) >= SHIPPING_MIN_SIDE_IN;
}

/**
 * The new label `file` should open on, or null when the open one, `doc`, will
 * do or the file makes its own (a saved label's JSON). A new label is on the
 * same stock as the open one, but a PDF is nearly always a shipping label, so
 * it gets 4x6 when that stock is too small for one.
 */
export function labelForDroppedFile(
  file: { name: string; type: string },
  doc: LabelDocument,
  isBlank: boolean,
  printerDpi: number,
): LabelDocument | null {
  const kind = importKind(file);
  if (kind === null || kind === "label") return null;
  if (isPdfFile(file) && !takesShippingLabel(doc)) {
    return { ...createDocument(), dpi: printerDpi };
  }
  return isBlank ? null : createBlankLike(doc);
}

interface Options {
  /** The new label to open first for this file, or null; see labelForDroppedFile. */
  labelFor: (file: File) => LabelDocument | null;
  openLabel: (doc: LabelDocument) => void;
  importFile: (file: File) => Promise<void>;
  /** The editor was opened for a file that isn't there. */
  onMissing: () => void;
}

export function useDroppedFiles(options: Options): void {
  const latest = useRef(options);
  latest.current = options;
  const [waiting, setWaiting] = useState<readonly File[]>([]);
  /** The file being imported, or just done: still first in line for a render or two after. */
  const started = useRef<File | null>(null);
  /** The file a label was already opened for, so a label that can't be saved isn't tried forever. */
  const openedFor = useRef<File | null>(null);

  useEffect(() => {
    const read = () => {
      if (location.hash !== HANDOFF_HASH) return;
      // First, so a reload or Back doesn't look for the files again.
      history.replaceState(history.state, "", `${location.pathname}${location.search}`);
      void takeFiles()
        .catch(() => [])
        .then((files) => {
          if (files.length === 0) latest.current.onMissing();
          else setWaiting((before) => [...before, ...files]);
        });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  // Every render, not on a dependency: opening a label for a file takes a
  // render to happen, and only then can the file go onto it.
  useEffect(() => {
    const file = waiting[0];
    if (!file || started.current === file) return;
    const { labelFor, openLabel, importFile } = latest.current;
    const label = labelFor(file);
    if (label) {
      if (openedFor.current !== file) {
        openedFor.current = file;
        openLabel(label);
      } else setWaiting([]); // Not saved; the editor is already saying why.
      return;
    }
    started.current = file;
    void importFile(file).finally(() => setWaiting((before) => before.slice(1)));
  });
}
