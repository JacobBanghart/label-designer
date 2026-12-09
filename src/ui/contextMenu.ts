/**
 * The canvas context menu's model: which commands a right-click (or Shift+F10,
 * or the Menu key) offers for the selection, and where the menu opens.
 *
 * Pure, so what is offered -- and when Bring forward is pointless -- is tested
 * without React. The commands themselves are the editor's existing actions.
 */

import type { LabelDocument } from "../core/document.ts";
import { t } from "../i18n/index.ts";
import type { Rect } from "./menuPlacement.ts";

export type ContextCommand =
  | "delete"
  | "duplicate"
  | "copy"
  | "forward"
  | "backward"
  | "onto-label";

export interface ContextItem {
  id: ContextCommand;
  label: string;
  /** The keyboard shortcut for the same command, shown beside it. */
  shortcut: string;
  disabled: boolean;
}

/**
 * Commands for `selectedIds`, in menu order. Empty when nothing is selected.
 * "Move onto label" appears only while part of the selection is off the label.
 */
export function contextMenuItems(
  doc: Pick<LabelDocument, "elements">,
  selectedIds: readonly string[],
  clippedIds: readonly string[],
): ContextItem[] {
  const indices = doc.elements
    .map((el, index) => (selectedIds.includes(el.id) ? index : -1))
    .filter((index) => index !== -1);
  if (indices.length === 0) return [];
  const count = doc.elements.length;
  // Already at the top (or bottom) together: the step would do nothing.
  const atTop = indices.every((index, i) => index === count - indices.length + i);
  const atBottom = indices.every((index, i) => index === i);

  const items: ContextItem[] = [
    {
      id: "duplicate",
      label: t("inspector.menu.duplicate"),
      shortcut: "Ctrl+D",
      disabled: false,
    },
    { id: "copy", label: t("inspector.menu.copy"), shortcut: "Ctrl+C", disabled: false },
    { id: "forward", label: t("inspector.bringForward"), shortcut: "Ctrl+]", disabled: atTop },
    { id: "backward", label: t("inspector.sendBack"), shortcut: "Ctrl+[", disabled: atBottom },
  ];
  if (selectedIds.some((id) => clippedIds.includes(id))) {
    items.push({
      id: "onto-label",
      label: t("inspector.moveOntoLabel"),
      shortcut: "",
      disabled: false,
    });
  }
  items.push({ id: "delete", label: t("inspector.menu.delete"), shortcut: "Del", disabled: false });
  return items;
}

/**
 * The anchor a context menu opens from: a zero-size rect at the pointer, as
 * wide as the menu, so placeMenu's right alignment puts the menu's left edge
 * at the pointer (the usual place) and still clamps it to the screen.
 */
export function pointAnchor(x: number, y: number, menuWidth: number): Rect {
  return { left: x, right: x + menuWidth, top: y, bottom: y };
}

/** Where a keyboard-opened menu goes: the selection's box, in screen pixels. */
export function selectionAnchor(
  box: { left: number; top: number; right: number; bottom: number },
  view: { originX: number; originY: number; scale: number; offsetX: number; offsetY: number },
): { x: number; y: number } {
  const x = view.originX + ((box.left + box.right) / 2 + view.offsetX) * view.scale;
  const y = view.originY + (box.bottom + view.offsetY) * view.scale;
  return { x: Math.round(x), y: Math.round(y) };
}
