/**
 * What the phone's editing bar says while a panel field has the keyboard.
 *
 * With the on-screen keyboard up, the phone layout drops the tool row, the
 * zoom controls and the tabs to make room (app.css), which also dropped every
 * sign of what was being edited. The bar names it instead. Pure, so the
 * wording is tested without a browser.
 */

import type { LabelDocument } from "../core/document.ts";
import { t, type MessageId } from "../i18n/index.ts";
import { layerRows } from "./layers.ts";

const TAB_NAMES: Record<string, MessageId> = {
  data: "canvas.context.data",
  printer: "canvas.context.printer",
  labels: "canvas.context.labels",
};

export function editingContext(
  doc: Pick<LabelDocument, "elements">,
  selectedIds: readonly string[],
  tab: string,
): string {
  if (tab !== "design") {
    const name = TAB_NAMES[tab];
    return name ? t(name) : tab;
  }
  const selected = layerRows(doc, selectedIds).filter((row) => row.selected);
  if (selected.length === 0) return t("canvas.context.label");
  if (selected.length > 1) return t("canvas.context.elements", { count: selected.length });
  const row = selected[0]!;
  return row.label === row.kindName
    ? row.kindName
    : t("canvas.context.named", { kind: row.kindName, name: row.label });
}
