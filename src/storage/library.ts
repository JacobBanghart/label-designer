/**
 * A library of saved labels.
 *
 * The app used to hold exactly one document. The real workflow is "open the
 * order label, change the order number, print", which needs named labels you
 * can come back to.
 *
 * Still localStorage: designs are small JSON. IndexedDB becomes worth it when
 * elements can carry embedded images.
 */

import { t } from "../i18n/index.ts";
import type { LabelDocument } from "../core/document.ts";
import type { Dataset } from "../core/merge.ts";
import { loadDataset, removeDataset, saveDataset } from "./dataset.ts";
import { nextId } from "../editor/operations.ts";
import { migrate } from "./local.ts";
import { writeEvictingTrash, type TrashItem } from "./trash.ts";

export const LIBRARY_KEY = "label-designer:library";
const ACTIVE_KEY = "label-designer:active";
/** The pre-library single-document key. Imported once, then left alone. */
const LEGACY_KEY = "label-designer:current";
/**
 * Marks the legacy import as done.
 *
 * Without this the import would be keyed on "the library is empty", which means
 * deleting every label resurrects the old document from the dead. A separate
 * marker makes the import genuinely one-time.
 */
const LEGACY_IMPORTED_KEY = "label-designer:legacy-imported";

export interface LibraryEntry {
  doc: LabelDocument;
  /** Epoch millis of the last save. Shown, but no longer used for ordering. */
  updatedAt: number;
  /**
   * Manual position in the list.
   *
   * Sorting by updatedAt made the list reshuffle on every autosave: the label
   * you were editing jumped to the top, so flipping between two labels moved
   * the target out from under the cursor. Order is now explicit and stable.
   */
  order: number;
}

export type Library = Record<string, LibraryEntry>;

function readRaw(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Write, reporting whether it worked.
 *
 * Failures used to be swallowed entirely. That was tolerable when a design was
 * a few kilobytes of JSON, but images are data URIs and a label carrying a
 * couple of photos can exhaust the ~5MB quota. Silently not saving is the worst
 * possible behaviour there, so callers surface it.
 */
function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export class StorageFullError extends Error {
  constructor() {
    super(t("library.storage.full"));
    this.name = "StorageFullError";
  }
}

/**
 * Parse the stored library, dropping any entry that fails validation.
 *
 * One corrupt document must not make the whole library unreadable; that would
 * turn a small bug into total data loss.
 */
export function parseLibrary(raw: unknown): Library {
  if (typeof raw !== "object" || raw === null) return {};

  const library: Library = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== "object" || value === null) continue;
    const entry = value as Partial<LibraryEntry>;
    const doc = migrate(entry.doc);
    if (!doc) continue;
    library[id] = {
      doc,
      updatedAt: typeof entry.updatedAt === "number" ? entry.updatedAt : 0,
      order: typeof entry.order === "number" ? entry.order : Number.MAX_SAFE_INTEGER,
    };
  }
  return library;
}

/**
 * Give every entry a real position.
 *
 * Entries saved before ordering existed come back with a sentinel order, so
 * they all tie and fall through to the name comparison -- which means the list
 * can still reshuffle as names change. Backfilling once, on first read, gives
 * every label a stable slot from then on.
 *
 * Existing positions are preserved; unordered entries are appended in name
 * order so the result is deterministic rather than dependent on object key
 * iteration.
 */
function backfillOrder(library: Library): Library {
  const unordered = Object.values(library).filter((e) => e.order === Number.MAX_SAFE_INTEGER);
  if (unordered.length === 0) return library;

  const ordered = Object.values(library).filter((e) => e.order !== Number.MAX_SAFE_INTEGER);
  let next = ordered.length === 0 ? 0 : Math.max(...ordered.map((e) => e.order)) + 1;

  const byName = [...unordered].sort((a, b) =>
    a.doc.name.localeCompare(b.doc.name, undefined, { numeric: true, sensitivity: "base" }),
  );
  for (const entry of byName) {
    library[entry.doc.id] = { ...entry, order: next };
    next += 1;
  }

  write(LIBRARY_KEY, library);
  return library;
}

export function loadLibrary(): Library {
  const library = parseLibrary(readRaw(LIBRARY_KEY));

  // One-time import of a pre-library document, so upgrading does not look like
  // the user's work vanished. Guarded by a marker rather than by emptiness --
  // see LEGACY_IMPORTED_KEY.
  if (readRaw(LEGACY_IMPORTED_KEY) !== true) {
    write(LEGACY_IMPORTED_KEY, true);
    const legacy = migrate(readRaw(LEGACY_KEY));
    if (legacy && !library[legacy.id]) {
      library[legacy.id] = { doc: legacy, updatedAt: Date.now(), order: nextOrder(library) };
      write(LIBRARY_KEY, library);
      write(ACTIVE_KEY, legacy.id);
    }
  }

  return backfillOrder(library);
}

/** Throws StorageFullError if the write did not land. */
export function saveToLibrary(doc: LabelDocument): void {
  const library = loadLibrary();
  // Keep an existing position; a new label goes to the end.
  const existing = library[doc.id];
  // Opening a label autosaves it unchanged. Rewriting it then made "updated"
  // say "just now" for a label nobody had touched, so the list stopped
  // answering "which one did I last change?".
  if (existing && JSON.stringify(existing.doc) === JSON.stringify(doc)) {
    write(ACTIVE_KEY, doc.id);
    return;
  }
  const order = existing?.order ?? nextOrder(library);
  library[doc.id] = { doc, updatedAt: Date.now(), order };

  // Recently deleted labels give their space up before a live one fails to save.
  if (!writeEvictingTrash(() => write(LIBRARY_KEY, library))) throw new StorageFullError();
  write(ACTIVE_KEY, doc.id);
}

export function removeFromLibrary(id: string): Library {
  const library = loadLibrary();
  delete library[id];
  write(LIBRARY_KEY, library);
  // Its merge data goes with it. Left behind, a large CSV kept eating the
  // same ~5MB quota the remaining labels need, with nothing able to reach it.
  removeDataset(id);

  if (readRaw(ACTIVE_KEY) === id) {
    const next = sortedEntries(library)[0];
    if (next) write(ACTIVE_KEY, next.doc.id);
    else localStorage.removeItem(ACTIVE_KEY);
  }

  return library;
}

/**
 * Drop the label `oldId` and put `newId` in its place in the list: an
 * untouched blank label giving way to the import or restore that replaces it
 * (see ui/labelLifecycle.ts). Not a delete -- nothing goes to the trash, since
 * there was nothing in it. Returns the library as stored.
 */
export function takePlaceOf(newId: string, oldId: string): Library {
  if (newId === oldId) return loadLibrary();
  const library = loadLibrary();
  const old = library[oldId];
  const entry = library[newId];
  if (old && entry) {
    library[newId] = { ...entry, order: old.order };
    write(LIBRARY_KEY, library);
  }
  return removeFromLibrary(oldId);
}

/**
 * Everything deleting a label throws away: its entry, with its place in the
 * list, and its merge data. Taken just before a delete so it can be undone.
 */
export interface LabelSnapshot {
  entry: LibraryEntry;
  dataset: Dataset;
}

export function snapshotLabel(id: string): LabelSnapshot | null {
  const entry = loadLibrary()[id];
  return entry ? { entry, dataset: loadDataset(id) } : null;
}

/**
 * Put a deleted label back exactly where it was, with its data.
 *
 * Throws StorageFullError like saveToLibrary. Does not change the active
 * label; reopening it is the caller's decision.
 */
export function restoreLabel({ entry, dataset }: LabelSnapshot): Library {
  const library = loadLibrary();
  library[entry.doc.id] = entry;
  if (!writeEvictingTrash(() => write(LIBRARY_KEY, library))) throw new StorageFullError();
  saveDataset(entry.doc.id, dataset);
  return library;
}

/**
 * What restoring `item` from the trash puts back.
 *
 * Normally exactly what was deleted, in its old place. If a label with its id
 * exists again (the delete was undone and the trash entry outlived it), the
 * restore comes back beside it as a copy rather than overwriting it.
 */
export function snapshotFromTrash(library: Library, { entry, dataset }: TrashItem): LabelSnapshot {
  if (!library[entry.doc.id]) return { entry, dataset };
  const doc = {
    ...entry.doc,
    id: nextId("doc"),
    name: uniqueName(
      library,
      t("library.name.restored", { name: entry.doc.name || t("library.untitled") }),
    ),
  };
  return { entry: { ...entry, doc, order: nextOrder(library) }, dataset };
}

/**
 * Move `id` to sit directly after `afterId` in the list, for a duplicate:
 * a copy at the far end of a long list was out of sight, and away from the
 * label it was made from.
 */
export function placeAfter(id: string, afterId: string): Library {
  const ids = sortedEntries(loadLibrary())
    .map((e) => e.doc.id)
    .filter((each) => each !== id);
  const at = ids.indexOf(afterId);
  if (at === -1) return loadLibrary();
  ids.splice(at + 1, 0, id);
  return reorderLibrary(ids);
}

export function setActiveId(id: string): void {
  write(ACTIVE_KEY, id);
}

/** The document to open on load, or null for a fresh start. */
export function loadActive(): LabelDocument | null {
  const library = loadLibrary();
  const activeId = readRaw(ACTIVE_KEY);

  if (typeof activeId === "string" && library[activeId]) return library[activeId].doc;

  // Active id missing or stale: fall back to the most recently saved label
  // rather than silently starting blank on top of existing work.
  return sortedEntries(library)[0]?.doc ?? null;
}

function nextOrder(library: Library): number {
  const orders = Object.values(library)
    .map((e) => e.order)
    .filter((n) => Number.isFinite(n) && n < Number.MAX_SAFE_INTEGER);
  return orders.length === 0 ? 0 : Math.max(...orders) + 1;
}

/**
 * Library entries in display order.
 *
 * Explicit `order` wins so drag-to-reorder sticks. Entries that have never been
 * ordered fall back to a natural-ish name comparison, which keeps "Untitled
 * label 2" before "Untitled label 10" instead of after it.
 */
export function sortedEntries(library: Library): LibraryEntry[] {
  return Object.values(library).sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.doc.name.localeCompare(b.doc.name, undefined, { numeric: true, sensitivity: "base" });
  });
}

/** Persist a new manual ordering, given ids in the desired order. */
export function reorderLibrary(ids: readonly string[]): Library {
  const library = loadLibrary();
  ids.forEach((id, index) => {
    const entry = library[id];
    if (entry) library[id] = { ...entry, order: index };
  });
  write(LIBRARY_KEY, library);
  return library;
}

/**
 * A unique "Untitled label N" for a new document.
 *
 * Numbering rather than repeating "Untitled label" so the list is navigable and
 * the alphabetical fallback is deterministic.
 */
export function nextUntitledName(library: Library): string {
  const used = new Set(Object.values(library).map((e) => e.doc.name));
  for (let n = 1; ; n++) {
    const candidate = t("library.untitledNumbered", { n: String(n) });
    if (!used.has(candidate)) return candidate;
  }
}

/**
 * `base`, or `base 2`, `base 3`... -- the first that no label is using.
 *
 * Copies and imports used to share their source's name, so the list showed two
 * identical rows and nothing said which was which.
 */
export function uniqueName(library: Library, base: string): string {
  const used = new Set(Object.values(library).map((e) => e.doc.name));
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base} ${n}`;
    if (!used.has(candidate)) return candidate;
  }
}

/**
 * What importing `incoming` should do, given the labels already saved.
 *
 *   - "new":  no label has its id; it is added as it is.
 *   - "same": a saved label is exactly this design; it is opened, not doubled.
 *   - "copy": a saved label has its id but differs; the import is added
 *             beside it under a new id and a name saying where it came from.
 *
 * Importing used to load the file under its own id, so the next autosave
 * silently replaced the saved label of that id -- even the one open -- with
 * whatever the file held. Nothing is ever overwritten now.
 *
 * `sameData`, given when the import brings merge data (a label link with
 * data), says whether the saved label of that id already has exactly that
 * data. If not, an identical design still comes in as a copy, so the saved
 * label's own data is never replaced.
 */
export type ImportPlan =
  | { kind: "new"; doc: LabelDocument }
  | { kind: "same"; doc: LabelDocument }
  | { kind: "copy"; doc: LabelDocument; clashesWith: string };

export function planImport(
  library: Library,
  incoming: LabelDocument,
  sameData?: (id: string) => boolean,
): ImportPlan {
  const existing = library[incoming.id];
  if (!existing) return { kind: "new", doc: incoming };
  if (
    JSON.stringify(existing.doc) === JSON.stringify(incoming) &&
    (sameData === undefined || sameData(incoming.id))
  ) {
    return { kind: "same", doc: existing.doc };
  }
  return {
    kind: "copy",
    doc: {
      ...incoming,
      id: nextId("doc"),
      name: uniqueName(
        library,
        t("library.name.imported", { name: incoming.name || t("library.untitled") }),
      ),
    },
    clashesWith: existing.doc.name,
  };
}
