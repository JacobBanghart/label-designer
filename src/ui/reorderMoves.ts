/**
 * Move up / Move down for lists that reorder by drag or Alt+Up / Alt+Down.
 *
 * Neither works under a finger: HTML5 drag and drop never starts from a touch,
 * and a phone has no Alt key. On a coarse pointer the Layers list shows a pair
 * of buttons per row instead. The Labels list keeps its rows to the label and
 * its delete button, and swaps delete for the pair in its Reorder mode, for
 * any pointer. These say which of them can move. Pure, so the rules are
 * tested without React.
 */

import { t } from "../i18n/index.ts";

export interface Moves {
  up: boolean;
  down: boolean;
}

/** Which way the row `id` can move in a list shown in `order`. */
export function rowMoves(order: readonly string[], id: string, locked = false): Moves {
  const index = order.indexOf(id);
  if (locked || index === -1) return { up: false, down: false };
  return { up: index > 0, down: index < order.length - 1 };
}

/**
 * Whether the Labels list offers Reorder mode: there is something to arrange,
 * and no filter hides labels (a filtered list has gaps, so a position in it
 * means nothing).
 */
export function canReorderLabels(count: number, filtering: boolean): boolean {
  return count > 1 && !filtering;
}

/** What a key does to the Labels list's Reorder mode: Escape leaves it. */
export function reorderModeKey(key: string, reordering: boolean): "leave" | null {
  return reordering && key === "Escape" ? "leave" : null;
}

/**
 * The hint under a reorderable list, for the pointer in use and, for labels,
 * whether Reorder mode is on.
 */
export function reorderHint(
  coarse: boolean,
  what: "layers" | "labels",
  reordering = false,
): string {
  if (what === "labels" && reordering) {
    return coarse
      ? t("inspector.reorder.labelsReorderingTouch")
      : t("inspector.reorder.labelsReorderingMouse");
  }
  if (coarse) {
    return what === "layers"
      ? t("inspector.reorder.layersTouch")
      : t("inspector.reorder.labelsTouch");
  }
  return what === "layers"
    ? t("inspector.reorder.layersMouse")
    : t("inspector.reorder.labelsMouse");
}
