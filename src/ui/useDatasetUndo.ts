/**
 * Changes to a label's merge data that throw something away -- replacing it
 * from a CSV, clearing it, removing a variable, deleting a record -- each with
 * an Undo in the app's one notice.
 *
 * The Data tab used to have two undo styles: the notice for most of these, and
 * an inline "Deleted record N. Undo" line for a deleted record. Everything goes
 * through the notice now.
 *
 * The notice is about the open label's data, so it goes when another label is
 * opened. It used to stay, offering to undo a CSV import on a label no longer
 * on screen.
 */

import { useCallback, useEffect, useRef } from "react";

import type { Dataset } from "../core/merge.ts";
import { t } from "../i18n/index.ts";
import type { ToastAction, ToastController } from "./Toast.tsx";

/** A precise undo, for a change later edits should survive (a deleted record). */
export interface DatasetUndo {
  /** The data with the change taken back, from the data as it is by then. */
  restore: (current: Dataset) => Dataset;
  /** The record to show afterwards. */
  index: number;
}

export type ReplaceDataset = (next: Dataset, message: string, undo?: DatasetUndo) => void;

interface Options {
  docId: string;
  dataset: Dataset;
  recordIndex: number;
  setDataset: (dataset: Dataset) => void;
  setRecordIndex: (index: number) => void;
  toast: ToastController;
}

export function useDatasetUndo({
  docId,
  dataset,
  recordIndex,
  setDataset,
  setRecordIndex,
  toast,
}: Options): ReplaceDataset {
  const latest = useRef(dataset);
  latest.current = dataset;
  const openDoc = useRef(docId);
  openDoc.current = docId;
  const shown = useRef(toast.toast);
  shown.current = toast.toast;
  /** The action of the last notice this hook showed. */
  const ours = useRef<ToastAction | null>(null);
  const { show, dismiss } = toast;

  const replace = useCallback<ReplaceDataset>(
    (next, message, undo) => {
      const forDoc = docId;
      const previous = dataset;
      const previousIndex = recordIndex;
      setDataset(next);
      const action: ToastAction = {
        label: t("data.undo"),
        run: () => {
          // The notice is dismissed on a label switch; this is belt and braces.
          if (openDoc.current !== forDoc) return;
          setDataset(undo ? undo.restore(latest.current) : previous);
          setRecordIndex(undo ? undo.index : previousIndex);
        },
      };
      ours.current = action;
      show({ message, action });
    },
    [docId, dataset, recordIndex, setDataset, setRecordIndex, show],
  );

  useEffect(() => {
    if (ours.current && shown.current?.action === ours.current) dismiss();
    ours.current = null;
  }, [docId, dismiss]);

  return replace;
}
