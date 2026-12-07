/**
 * What the phone's editing bar says while a panel field has the keyboard.
 *
 * With the on-screen keyboard up, the phone layout drops the tool row, the
 * zoom controls and the tabs to make room (app.css), which also dropped every
 * sign of what was being edited. The bar names it instead. Pure, so the
 * wording is tested without a browser.
 */

import type { LabelDocument } from "../core/document.ts";
import { layerRows } from "./layers.ts";

const TAB_NAMES: Record<string, string> = {
  data: "Data",
  printer: "Printer settings",
  labels: "Labels",
};

export function editingContext(
  doc: Pick<LabelDocument, "elements">,
  selectedIds: readonly string[],
  tab: string,
): string {
  if (tab !== "design") return TAB_NAMES[tab] ?? tab;
  const selected = layerRows(doc, selectedIds).filter((row) => row.selected);
  if (selected.length === 0) return "Label";
  if (selected.length > 1) return `${selected.length} elements`;
  const row = selected[0]!;
  return row.label === row.kindName ? row.kindName : `${row.kindName}: ${row.label}`;
}
