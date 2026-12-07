/**
 * Move up / Move down for lists that reorder by drag or Alt+Up / Alt+Down.
 *
 * Neither works under a finger: HTML5 drag and drop never starts from a touch,
 * and a phone has no Alt key. On a coarse pointer the Layers list and the
 * Labels list show a pair of buttons per row instead; these say which of them
 * can move. Pure, so the rules are tested without React.
 */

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

/** The hint under a reorderable list, for the pointer in use. */
export function reorderHint(coarse: boolean, what: "layers" | "labels"): string {
  if (coarse) {
    return what === "layers"
      ? "Tap a row to select it. ↑ and ↓ move it up or down the stack."
      : "Use ↑ and ↓ beside a label to reorder.";
  }
  return what === "layers"
    ? "Shift-click to add to the selection. Drag or Alt+↑/↓ to reorder."
    : "Drag, or press Alt+↑ / Alt+↓, to reorder.";
}
