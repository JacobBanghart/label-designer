/**
 * One sync with the shared copy, in a folder or a cloud service: read the
 * file, merge (merge.ts), change what is stored here, then write the file.
 *
 * Here first, there second: if the write fails, this browser has the merged
 * labels and knows their versions, and the next sync writes them. The other
 * way round could record as synced something this browser never saved.
 */

import { t } from "../i18n/index.ts";
import { nextId } from "../editor/operations.ts";
import {
  backupFromStorage,
  parseBackup,
  storeBackupTemplates,
  storeLibrary,
  type Backup,
  type BackupLabel,
} from "../storage/backup.ts";
import { removeDataset, saveDataset } from "../storage/dataset.ts";
import {
  LIBRARY_KEY,
  loadLibrary,
  snapshotLabel,
  StorageFullError,
  uniqueName,
} from "../storage/library.ts";
import { pushToTrash, TRASH_LIMIT } from "../storage/trash.ts";
import { loadUserTemplates, TEMPLATES_KEY } from "../storage/userTemplates.ts";
import { isUntouchedLabel } from "../ui/labelLifecycle.ts";
import {
  emptyBase,
  planSync,
  type MergePlan,
  type SharedCopy,
  type SharedVersions,
  type SyncBase,
  type Version,
} from "./merge.ts";
import { StoreError, type SharedStore } from "./store.ts";

const BASE_KEY = "label-designer:cloud-base";

/** What the last sync with a store left known, and which file it was with. */
interface StoredBase extends SyncBase {
  /** The file's own id: another account's file, or a new one, starts from nothing. */
  copyId: string;
}

/** The file is a backup file (backup.ts) with an id and versions, so Import backup… reads it too. */
type SharedBackup = Backup & SharedCopy & { copyId: string };

function loadBase(id: string): StoredBase | null {
  try {
    const raw = localStorage.getItem(`${BASE_KEY}:${id}`);
    const base = raw ? (JSON.parse(raw) as StoredBase) : null;
    const known = (set: SyncBase["labels"] | undefined) => set?.items && set.deleted;
    return base?.device &&
      typeof base.copyId === "string" &&
      known(base.labels) &&
      known(base.templates)
      ? base
      : null;
  } catch {
    return null;
  }
}

function saveBase(id: string, base: StoredBase): void {
  try {
    localStorage.setItem(`${BASE_KEY}:${id}`, JSON.stringify(base));
  } catch {
    // Without it the next sync keeps both versions of anything that differs.
    localStorage.removeItem(`${BASE_KEY}:${id}`);
  }
}

/** Forget the last sync with a store, for when another one takes its place. */
export function forgetSync(id: string): void {
  localStorage.removeItem(`${BASE_KEY}:${id}`);
}

/** The file can't be read; `message` says why. Nothing was changed. */
export class SharedFileError extends Error {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Versions by id, leaving out anything that isn't one. */
function readVersions(value: unknown): Record<string, Version> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, Version] =>
        isRecord(entry[1]) && Object.values(entry[1]).every(Number.isSafeInteger),
    ),
  );
}

function readCopy(text: string): SharedBackup {
  const parsed = parseBackup(text);
  if (!parsed.ok) throw new SharedFileError(parsed.reason);
  // Writing the file back without what couldn't be read would delete it.
  if (parsed.skipped) throw new SharedFileError(t("library.cloud.damaged"));
  const { copyId, versions } = JSON.parse(text) as { copyId?: unknown; versions?: unknown };
  const read = (list: "labels" | "templates"): SharedVersions => {
    const set = isRecord(versions) ? versions[list] : null;
    return isRecord(set)
      ? { items: readVersions(set.items), deleted: readVersions(set.deleted) }
      : { items: {}, deleted: {} };
  };
  return {
    ...parsed.backup,
    versions: { labels: read("labels"), templates: read("templates") },
    copyId: typeof copyId === "string" ? copyId : "",
  };
}

/**
 * Whether everything stored under `key` could be read. When some of it is
 * damaged, what is missing was lost rather than deleted, and must not be
 * deleted on the person's other computers.
 */
function readsWhole(key: string, count: number): boolean {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null") as object | null;
    return raw !== null && Object.keys(raw).length === count;
  } catch {
    return false;
  }
}

export interface SyncResult {
  /** Labels in the file now. */
  total: number;
  plan: MergePlan;
}

/** Whether a sync changed anything stored in this browser. */
export function changesHere({ labels, templates }: MergePlan): boolean {
  return [labels, templates].some(
    ({ added, updated, copied, removed }) =>
      added.length + updated.length + copied.length + removed.length > 0,
  );
}

/** Stores what the plan changes here. Throws StorageFullError with nothing changed. */
function applyHere(plan: MergePlan): void {
  const { added, updated, copied, removed } = plan.labels;
  const library = loadLibrary();
  const snapshots = removed.map(snapshotLabel).filter((snapshot) => snapshot !== null);
  let order = Object.values(library).reduce((max, entry) => Math.max(max, entry.order), -1) + 1;
  for (const { doc, updatedAt } of updated) {
    library[doc.id] = { doc, updatedAt, order: library[doc.id]?.order ?? order++ };
  }
  for (const { doc, updatedAt } of [...added, ...copied]) {
    library[doc.id] = { doc, updatedAt, order: order++ };
  }
  for (const id of removed) delete library[id];

  if (added.length + updated.length + copied.length + removed.length > 0) {
    if (!storeLibrary(library)) throw new StorageFullError();
    const store = ({ doc, dataset }: BackupLabel) =>
      saveDataset(doc.id, dataset ?? { names: [], records: [] });
    [...added, ...updated, ...copied].forEach(store);
    removed.forEach(removeDataset);
    // Last, so it only takes space that is left.
    for (const snapshot of snapshots) pushToTrash({ ...snapshot, deletedAt: Date.now() });
  }
  const templates = plan.templates;
  const { added: newer, updated: changed, copied: both, removed: gone } = templates;
  if (newer.length + changed.length + both.length + gone.length > 0) {
    if (!storeBackupTemplates(templates.all)) throw new StorageFullError();
  }
}

/**
 * Syncs with `store`. `beforeMerge` is called once the file has arrived, to
 * save the open label's newest edits and say which label that is; null stops
 * the sync, for when they can't be saved. `onMerged` is called as soon as
 * what is stored here has changed, before anything else can happen, so an
 * edit is never made to a version that was just replaced.
 */
export async function syncWith(
  store: SharedStore,
  beforeMerge: () => string | null,
  onMerged: (plan: MergePlan) => void,
  retry = true,
): Promise<SyncResult | null> {
  const file = await store.read();
  const remote = file ? readCopy(file.text) : null;

  // From here to the write nothing waits, so nothing can be edited in between.
  const openId = beforeMerge();
  if (openId === null) return null;
  const stored = loadBase(store.id);
  // A file gone missing is made again from what is known; another one starts from nothing.
  const base =
    stored && (!remote || stored.copyId === remote.copyId)
      ? stored
      : emptyBase(crypto.randomUUID().slice(0, 8));
  const library = loadLibrary();
  const templates = loadUserTemplates();
  const templateNames = new Set(templates.map((template) => template.doc.name));
  const whole =
    readsWhole(LIBRARY_KEY, Object.keys(library).length) &&
    (Object.keys(base.templates.items).length === 0 || readsWhole(TEMPLATES_KEY, templates.length));
  const local = backupFromStorage();
  // An untouched blank is not anyone's work; it stays here and goes nowhere.
  local.labels = local.labels.filter(
    ({ doc, dataset }) =>
      Object.hasOwn(base.labels.items, doc.id) ||
      remote?.labels.some((label) => label.doc.id === doc.id) ||
      !isUntouchedLabel(doc, dataset ?? { names: [], records: [] }),
  );
  const plan = planSync(local, remote, base, {
    openId,
    maxDeleted: whole ? TRASH_LIMIT : 0,
    copyLabel: (label) => {
      const name = uniqueName(
        library,
        t("library.name.imported", { name: label.doc.name || t("library.untitled") }),
      );
      const doc = { ...label.doc, id: nextId("doc"), name };
      library[doc.id] = { doc, updatedAt: 0, order: 0 }; // So the next copy's name differs.
      return { ...label, doc };
    },
    copyTemplate: (template) => {
      const imported = t("library.name.imported", { name: template.doc.name });
      let name = imported;
      for (let n = 2; templateNames.has(name); n++) name = `${imported} ${n}`;
      templateNames.add(name);
      return { ...template, id: nextId("template"), doc: { ...template.doc, name } };
    },
  });
  applyHere(plan);
  if (changesHere(plan)) onMerged(plan);

  const copyId = remote
    ? remote.copyId || crypto.randomUUID()
    : (stored?.copyId ?? crypto.randomUUID());
  // Before writing: these versions are this browser's now, whether or not the file gets them.
  saveBase(store.id, { ...plan.base, copyId });
  if (plan.changesShared || !remote?.copyId) {
    const copy: SharedBackup = {
      ...local,
      labels: plan.labels.all,
      templates: plan.templates.all,
      versions: { labels: plan.labels.versions, templates: plan.templates.versions },
      copyId,
    };
    try {
      await store.write(JSON.stringify(copy), file);
    } catch (error) {
      // Another computer got in first: merge with what it wrote.
      if (retry && error instanceof StoreError && error.problem === "conflict") {
        return syncWith(store, beforeMerge, onMerged, false);
      }
      throw error;
    }
  }
  return { total: plan.labels.all.length, plan };
}
