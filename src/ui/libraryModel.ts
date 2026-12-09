/**
 * What the label list, the header's label switcher and the trash show. Pure,
 * so it is tested without React.
 */

import type { LabelDocument } from "../core/document.ts";
import { documentStock, sizeName, supportsOrientation } from "../core/label.ts";
import { DPI } from "../core/units.ts";
import { sortedEntries, type Library, type LibraryEntry } from "../storage/library.ts";
import type { TrashItem } from "../storage/trash.ts";
import { t } from "../i18n/index.ts";
import { shapeOf } from "./OrientationToggle.tsx";

/** Above this many labels the list gets a filter box. */
export const FILTER_THRESHOLD = 6;
/** How many labels the header switcher lists before "All labels...". */
export const SWITCHER_LIMIT = 8;

/** The name shown for a label that has none, in the current language. */
export function untitledName(): string {
  return t("library.untitled");
}

/**
 * The stock as a person names it, width first, as it sits on screen: a 4x6
 * turned wide is '6" x 4" wide', never the internal id ("round108") or the
 * stock's portrait name ('4" x 6"' on a wide badge read as the wrong label).
 * Named by the same sizeName() as the Size menu, so custom stock reads
 * '50 x 30 mm wide', with rounded corners and a DPI other than 203 noted.
 */
export function sizeDescription(
  doc: Pick<LabelDocument, "sizeId" | "customSize" | "orientation" | "dpi">,
): string {
  const { cornerRadiusIn, ...stock } = documentStock(doc);
  const name = sizeName(stock, doc.orientation);
  const parts = [supportsOrientation(stock) ? `${name} ${shapeOf(doc, doc.orientation)}` : name];
  if (cornerRadiusIn) parts.push(t("library.meta.roundedCorners"));
  if (doc.dpi !== DPI) parts.push(`${doc.dpi} DPI`);
  return parts.join(t("library.meta.listSeparator"));
}

export function elementCount(doc: Pick<LabelDocument, "elements">): string {
  return t("library.meta.elements", { count: doc.elements.length });
}

/**
 * The library in display order, with the open label's entry showing the live
 * document rather than its last autosave -- otherwise its element count and
 * name lag the canvas until the debounce settles ("9 elements" just after a
 * delete left 8).
 */
export function libraryRows(library: Library, live: LabelDocument): LibraryEntry[] {
  return sortedEntries(library).map((entry) =>
    entry.doc.id === live.id && entry.doc !== live ? { ...entry, doc: live } : entry,
  );
}

/** Entries whose name contains every word of `query`, case-insensitively. */
export function filterEntries(entries: readonly LibraryEntry[], query: string): LibraryEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...entries];
  return entries.filter((entry) => {
    const name = (entry.doc.name || untitledName()).toLowerCase();
    return words.every((word) => name.includes(word));
  });
}

/**
 * The labels the header switcher lists: all of them, in list order, while they
 * fit; past SWITCHER_LIMIT, the most recently changed ones (the open label
 * always among them), still in list order so the menu does not reshuffle as
 * you flip between two of them.
 */
export function switcherEntries(
  library: Library,
  live: LabelDocument,
  limit = SWITCHER_LIMIT,
): LibraryEntry[] {
  const rows = libraryRows(library, live);
  if (rows.length <= limit) return rows;
  const recent = new Set(
    [...rows]
      .sort(
        (a, b) =>
          Number(b.doc.id === live.id) - Number(a.doc.id === live.id) || b.updatedAt - a.updatedAt,
      )
      .slice(0, limit)
      .map((entry) => entry.doc.id),
  );
  return rows.filter((entry) => recent.has(entry.doc.id));
}

/** Coarse relative time. Precision beyond "which one did I just touch" is noise. */
export function relativeTime(epochMillis: number, now = Date.now()): string {
  const seconds = Math.round((now - epochMillis) / 1000);
  if (seconds < 60) return t("library.time.justNow");
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return t("library.time.minutes", { count: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t("library.time.hours", { count: hours });
  return t("library.time.days", { count: Math.round(hours / 24) });
}

/** One line under a trashed label's name: when it went, and what it held. */
export function trashMeta({ entry, dataset, deletedAt }: TrashItem, now = Date.now()): string {
  const records = dataset.records.length;
  return [
    t("library.meta.deleted", { time: relativeTime(deletedAt, now) }),
    elementCount(entry.doc),
    records > 0 ? t("library.meta.records", { count: records }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A label just deleted from the list, holding its row until the pointer leaves. */
export interface DeletedRow {
  id: string;
  name: string;
  /** Its index in the unfiltered list when it went. */
  index: number;
  /** Its row's height in CSS px, so the held row takes exactly its space. */
  height?: number;
}

export type ListRow = { kind: "label"; entry: LibraryEntry } | { kind: "deleted"; row: DeletedRow };

/**
 * The rows to draw, with a just-deleted label's row held in place.
 *
 * Without it the next row slid up into the gap, putting its x under the
 * pointer that had just clicked one: a second click deleted a second label.
 * The held row goes once the label is back (Undo) or the caller drops it.
 * Not inside a filtered list, where the rows around it are not its neighbours.
 */
export function rowsWithDeleted(
  entries: readonly LibraryEntry[],
  deleted: DeletedRow | null,
  filtering: boolean,
): ListRow[] {
  const rows: ListRow[] = entries.map((entry) => ({ kind: "label", entry }));
  if (!deleted || filtering || entries.some((e) => e.doc.id === deleted.id)) return rows;
  rows.splice(Math.min(deleted.index, rows.length), 0, { kind: "deleted", row: deleted });
  return rows;
}
