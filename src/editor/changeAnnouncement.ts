/**
 * What a delete, an undo or a redo did, in words, for the canvas's live
 * region (SelectionAnnouncer.tsx): "Deleted Text 'Widget'", "Undone: Text
 * 'Widget' restored", "Redone".
 *
 * The canvas is a bitmap. Without this, Delete said only "Nothing selected"
 * and Ctrl+Z said nothing at all.
 */

import type { Element, LabelDocument } from "../core/document.ts";
import { t } from "../i18n/index.ts";
import type { History } from "./history.ts";
import { describeElement } from "./keyboardSelection.ts";

export interface EditorSnapshot {
  history: History<LabelDocument>;
  selectedIds: readonly string[];
}

/** Whether `next` is `prev` one Undo or one Redo later. */
export function historyMove(
  prev: History<LabelDocument>,
  next: History<LabelDocument>,
): "undo" | "redo" | null {
  if (prev.present === next.present) return null;
  if (next.future.length === prev.future.length + 1 && next.future[0] === prev.present) {
    return "undo";
  }
  if (prev.future.length === next.future.length + 1 && prev.future[0] === next.present) {
    return "redo";
  }
  return null;
}

function missingFrom(from: LabelDocument, other: LabelDocument): Element[] {
  const ids = new Set(other.elements.map((el) => el.id));
  return from.elements.filter((el) => !ids.has(el.id));
}

function counted(
  elements: readonly Element[],
  one: "canvas.change.removed" | "canvas.change.restored",
  many: "canvas.change.removedMany" | "canvas.change.restoredMany",
): string {
  return elements.length === 1
    ? t(one, { element: describeElement(elements[0]!) })
    : t(many, { count: elements.length });
}

/**
 * The change from `prev` to `next` worth saying, or null. Only a delete (the
 * selection's elements gone in a new step) or an undo/redo counts; edits,
 * moves and another label opening do not.
 */
export function describeChange(prev: EditorSnapshot, next: EditorSnapshot): string | null {
  const before = prev.history.present;
  const after = next.history.present;
  if (before === after || before.id !== after.id) return null;
  const removed = missingFrom(before, after);
  const added = missingFrom(after, before);

  const move = historyMove(prev.history, next.history);
  if (move) {
    // What came or went, when that is the whole story; otherwise just the verb.
    const change =
      removed.length > 0 && added.length === 0
        ? counted(removed, "canvas.change.removed", "canvas.change.removedMany")
        : added.length > 0 && removed.length === 0
          ? counted(added, "canvas.change.restored", "canvas.change.restoredMany")
          : null;
    if (move === "undo") {
      return change ? t("canvas.change.undoneWith", { change }) : t("canvas.change.undone");
    }
    return change ? t("canvas.change.redoneWith", { change }) : t("canvas.change.redone");
  }

  // A delete takes the selection; a template replacing the label takes all.
  const deleted =
    removed.length > 0 &&
    added.length === 0 &&
    removed.every((el) => prev.selectedIds.includes(el.id));
  if (!deleted) return null;
  return removed.length === 1
    ? t("canvas.change.deleted", { element: describeElement(removed[0]!) })
    : t("canvas.change.deletedMany", { count: removed.length });
}
