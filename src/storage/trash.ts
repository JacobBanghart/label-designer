/**
 * Recently deleted labels.
 *
 * Deleting a label offers Undo for a few seconds, and Ctrl+Z belongs to the
 * open document, so once that notice had gone a deleted label was gone for
 * good. The trash keeps the last few, with their merge data, until they are
 * restored or pushed out.
 *
 * It must never cost real work its storage. Entries are only kept while they
 * fit: a push that does not fit evicts the oldest entries until it does, and a
 * save of a live label that hits the quota empties the trash oldest-first
 * before giving up (see evictOldestFromTrash, used by the library and the
 * dataset store).
 */

import type { Dataset } from "../core/merge.ts";
import type { LabelSnapshot } from "./library.ts";
import { migrate } from "./local.ts";

const TRASH_KEY = "label-designer:trash";
export const TRASH_LIMIT = 10;

/** Everything a delete threw away (its entry, with its place in the list, and its data), and when. */
export interface TrashItem extends LabelSnapshot {
  /** Epoch millis. */
  deletedAt: number;
}

function isDataset(value: unknown): value is Dataset {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<Dataset>;
  return Array.isArray(candidate.names) && Array.isArray(candidate.records);
}

/** The stored trash, newest first. Entries that fail validation are dropped. */
export function parseTrash(raw: unknown): TrashItem[] {
  if (!Array.isArray(raw)) return [];
  const items: TrashItem[] = [];
  for (const value of raw as unknown[]) {
    if (typeof value !== "object" || value === null) continue;
    const item = value as Partial<TrashItem>;
    const entry = (item.entry ?? {}) as Partial<LabelSnapshot["entry"]>;
    const doc = migrate(entry.doc);
    if (!doc) continue;
    items.push({
      entry: {
        doc,
        updatedAt: typeof entry.updatedAt === "number" ? entry.updatedAt : 0,
        order: typeof entry.order === "number" ? entry.order : Number.MAX_SAFE_INTEGER,
      },
      dataset: isDataset(item.dataset) ? item.dataset : { names: [], records: [] },
      deletedAt: typeof item.deletedAt === "number" ? item.deletedAt : 0,
    });
  }
  return items.sort((a, b) => b.deletedAt - a.deletedAt).slice(0, TRASH_LIMIT);
}

export function loadTrash(): TrashItem[] {
  try {
    const raw = localStorage.getItem(TRASH_KEY);
    return raw ? parseTrash(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/** Write `items`, or as many of the newest as fit. Returns what was kept. */
function store(items: readonly TrashItem[]): TrashItem[] {
  for (let count = items.length; count > 0; count--) {
    const kept = items.slice(0, count);
    try {
      localStorage.setItem(TRASH_KEY, JSON.stringify(kept));
      return kept;
    } catch {
      // Too big: drop the oldest and try again.
    }
  }
  try {
    localStorage.removeItem(TRASH_KEY);
  } catch {
    /* nothing meaningful to do */
  }
  return [];
}

/**
 * Put a deleted label in the trash, newest first, replacing an older copy of
 * the same label (deleted, undone, deleted again) and keeping at most
 * TRASH_LIMIT. Returns the trash as stored.
 *
 * When even this one label does not fit beside the others, the older entries
 * go first; when it does not fit alone, the trash is left as it was -- the
 * Undo notice still holds it in memory.
 */
export function pushToTrash(item: TrashItem): TrashItem[] {
  const previous = loadTrash();
  const next = [item, ...previous.filter((t) => t.entry.doc.id !== item.entry.doc.id)].slice(
    0,
    TRASH_LIMIT,
  );
  const kept = store(next);
  return kept.length === 0 && previous.length > 0 ? store(previous) : kept;
}

/** Take one label out of the trash (restored, or undone). Returns the rest. */
export function removeFromTrash(docId: string): TrashItem[] {
  const items = loadTrash();
  const rest = items.filter((t) => t.entry.doc.id !== docId);
  return rest.length === items.length ? items : store(rest);
}

/**
 * Drop the oldest trash entry to free space for a real save. Returns false when
 * the trash was already empty, so a caller's retry loop knows to stop.
 */
export function evictOldestFromTrash(): boolean {
  const items = loadTrash();
  if (items.length === 0) return false;
  store(items.slice(0, -1));
  return true;
}

/**
 * Run `attempt` (a storage write returning whether it landed), evicting trash
 * entries oldest-first while it keeps failing. Real work always wins over the
 * trash.
 */
export function writeEvictingTrash(attempt: () => boolean): boolean {
  if (attempt()) return true;
  while (evictOldestFromTrash()) {
    if (attempt()) return true;
  }
  return false;
}
