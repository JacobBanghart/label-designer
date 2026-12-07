/**
 * What the label list, the header's label switcher and the trash show. Pure,
 * so it is tested without React.
 */

import type { LabelDocument } from "../core/document.ts";
import { getLabelSize, resolveGeometry, supportsOrientation } from "../core/label.ts";
import { sortedEntries, type Library, type LibraryEntry } from "../storage/library.ts";
import type { TrashItem } from "../storage/trash.ts";
import { shapeOf } from "./OrientationToggle.tsx";

/** Above this many labels the list gets a filter box. */
export const FILTER_THRESHOLD = 6;
/** How many labels the header switcher lists before "All labels...". */
export const SWITCHER_LIMIT = 8;

export const UNTITLED = "Untitled label";

/**
 * The stock as a person names it, width first, as it sits on screen: a 4x6
 * turned wide is '6" x 4" wide', never the internal id ("round108") or the
 * stock's portrait name ('4" x 6"' on a wide badge read as the wrong label).
 */
export function sizeDescription(
  doc: Pick<LabelDocument, "sizeId" | "orientation" | "dpi">,
): string {
  if (!supportsOrientation(doc.sizeId)) return getLabelSize(doc.sizeId).label;
  const { widthIn, heightIn } = resolveGeometry(doc.sizeId, doc.orientation, doc.dpi);
  return `${widthIn}" x ${heightIn}" ${shapeOf(doc, doc.orientation)}`;
}

export function elementCount(doc: Pick<LabelDocument, "elements">): string {
  const n = doc.elements.length;
  return `${n} ${n === 1 ? "element" : "elements"}`;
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
    const name = (entry.doc.name || UNTITLED).toLowerCase();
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
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

/** One line under a trashed label's name: when it went, and what it held. */
export function trashMeta({ entry, dataset, deletedAt }: TrashItem, now = Date.now()): string {
  const records = dataset.records.length;
  return [
    `deleted ${relativeTime(deletedAt, now)}`,
    elementCount(entry.doc),
    records > 0 ? `${records} ${records === 1 ? "record" : "records"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
