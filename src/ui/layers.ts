/**
 * The Layers list's model: one row per element, top of the stack first.
 *
 * The canvas only lets you click what is on top. An element covered by
 * another, shrunk to nothing, or dragged off the label had no handle at all;
 * the list gives every element one. Pure, so the naming is tested without React.
 */

import type { Element, LabelDocument } from "../core/document.ts";
import { symbologyName } from "../editor/barcodeName.ts";
import { parseWifi } from "../editor/qrContent.ts";
import { t, type MessageId } from "../i18n/index.ts";

export type LayerIcon = Element["kind"] | "qr";

export interface LayerRow {
  id: string;
  icon: LayerIcon;
  /** What the element is, in a word: "Text", "Barcode", "Rectangle". */
  kindName: string;
  /** Short, recognisable: the text itself, "Code 128 0123…", "Image 2". */
  label: string;
  selected: boolean;
  /** Lies at least partly outside the label, so it will be cut off. */
  clipped: boolean;
  /** Clipped only by a band of the label the printer can't print. */
  unprintable: boolean;
  /** Position in paint order (0 = bottom), for moveTo. */
  paintIndex: number;
}

const KIND_NAMES: Record<Element["kind"], MessageId> = {
  text: "inspector.layers.kind.text",
  rect: "inspector.layers.kind.rect",
  ellipse: "inspector.layers.kind.ellipse",
  line: "inspector.layers.kind.line",
  arrow: "inspector.layers.kind.arrow",
  freehand: "inspector.layers.kind.freehand",
  image: "inspector.layers.kind.image",
  barcode: "inspector.layers.kind.barcode",
};

/** Long enough to tell rows apart, short enough for a 280px sidebar. */
export const LABEL_MAX = 28;

export function truncate(text: string, max = LABEL_MAX): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Rows for `doc`, topmost first, the way every layers panel lists them.
 *
 * Elements with nothing of their own to show (shapes, images, empty text) are
 * numbered by kind in paint order -- "Rectangle 2" -- so two of them are still
 * two different rows; a lone one is just "Rectangle".
 */
export function layerRows(
  doc: Pick<LabelDocument, "elements">,
  selectedIds: readonly string[] = [],
  clippedIds: readonly string[] = [],
  bandIds: readonly string[] = [],
): LayerRow[] {
  const unnamedCount = new Map<string, number>();
  for (const el of doc.elements) {
    if (ownLabel(el) === null) unnamedCount.set(el.kind, (unnamedCount.get(el.kind) ?? 0) + 1);
  }
  const seen = new Map<string, number>();

  const rows = doc.elements.map((el, paintIndex): LayerRow => {
    let label = ownLabel(el);
    if (label === null) {
      const n = (seen.get(el.kind) ?? 0) + 1;
      seen.set(el.kind, n);
      const kind = t(KIND_NAMES[el.kind]);
      label =
        (unnamedCount.get(el.kind) ?? 0) > 1 ? t("inspector.layers.numbered", { kind, n }) : kind;
    }
    return {
      id: el.id,
      icon: el.kind === "barcode" && el.symbology === "qr" ? "qr" : el.kind,
      kindName:
        el.kind === "barcode" && el.symbology === "qr"
          ? t("inspector.layers.kind.qr")
          : t(KIND_NAMES[el.kind]),
      label,
      selected: selectedIds.includes(el.id),
      clipped: clippedIds.includes(el.id),
      unprintable: bandIds.includes(el.id),
      paintIndex,
    };
  });
  return rows.reverse();
}

/** The element's own words, or null for one that has none. */
function ownLabel(el: Element): string | null {
  if (el.kind === "text") {
    if (el.binding) return `{${el.binding}}`;
    const firstLine = el.text
      .split("\n")
      .find((line) => line.trim() !== "")
      ?.trim();
    return firstLine ? truncate(firstLine) : null;
  }
  if (el.kind === "barcode") {
    const wifi = el.symbology === "qr" && !el.binding ? parseWifi(el.value) : null;
    if (wifi) {
      return truncate(wifi.ssid ? t("inspector.layers.wifiNamed", { ssid: wifi.ssid }) : "Wi-Fi");
    }
    const value = el.binding ? `{${el.binding}}` : el.value.trim();
    const name = symbologyName(el).split(" / ")[0]!;
    return truncate(value ? `${name} ${value}` : name);
  }
  if (el.kind === "image" && el.name?.trim()) return truncate(el.name.trim());
  return null;
}

/**
 * The row's accessible name: "Text: Ship to", "Barcode: Code 128 0123". A row
 * whose label already is its kind -- "Rectangle", "Rectangle 2" -- says it
 * once, not "Rectangle: Rectangle".
 */
export function layerName(
  row: Pick<LayerRow, "kindName" | "label" | "clipped"> & { unprintable?: boolean },
): string {
  const repeats =
    row.label === row.kindName ||
    (/^ \d+$/.test(row.label.slice(row.kindName.length)) && row.label.startsWith(row.kindName));
  const name = repeats
    ? row.label
    : t("inspector.layers.name", { kind: row.kindName, label: row.label });
  if (row.unprintable) return t("inspector.layers.unprintable", { name });
  return row.clipped ? t("inspector.layers.outside", { name }) : name;
}

/**
 * The paint index a dragged row lands on when dropped on `targetId`'s row.
 *
 * Rows are listed top first, so the list is paint order reversed; dropping on a
 * row takes that row's place, which is the same rule the label list uses.
 */
export function dropIndex(rows: readonly LayerRow[], targetId: string): number | null {
  return rows.find((row) => row.id === targetId)?.paintIndex ?? null;
}

/**
 * Which ids a keyboard reorder on `id`'s row moves: the whole selection when
 * the row is part of it, otherwise just that row.
 */
export function reorderTargets(id: string, selectedIds: readonly string[]): readonly string[] {
  return selectedIds.includes(id) ? selectedIds : [id];
}
