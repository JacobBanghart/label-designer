/**
 * One sync with one service: read its file, merge (merge.ts), change what is
 * stored here, then write the file.
 *
 * Here first, there second: if the write fails, this browser has the merged
 * labels and the last sync's fingerprints, and the next sync simply finds
 * both sides agreeing on them. The other way round could record as synced
 * something this browser never saved.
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
import { loadLibrary, snapshotLabel, StorageFullError, uniqueName } from "../storage/library.ts";
import { pushToTrash, TRASH_LIMIT } from "../storage/trash.ts";
import { loadUserTemplates } from "../storage/userTemplates.ts";
import { isUntouchedLabel } from "../ui/labelLifecycle.ts";
import { EMPTY_BASE, planSync, type MergePlan, type SyncBase } from "./merge.ts";
import { CloudError, type CloudService, type CloudServiceId } from "./services.ts";

const BASE_KEY = "label-designer:cloud-base";

/** The last sync with a service, and which file it was with. */
interface StoredBase extends SyncBase {
  /** The file's own id: another account's file, or a new one, starts from nothing. */
  copyId: string;
}

/** The cloud file is a backup file (backup.ts) with an id, so Import backup… reads it too. */
type CloudCopy = Backup & { copyId: string };

function loadBase(id: CloudServiceId): StoredBase | null {
  try {
    const raw = localStorage.getItem(`${BASE_KEY}:${id}`);
    const base = raw ? (JSON.parse(raw) as StoredBase) : null;
    return base && typeof base.copyId === "string" && base.labels && base.templates ? base : null;
  } catch {
    return null;
  }
}

function saveBase(id: CloudServiceId, base: StoredBase): void {
  try {
    localStorage.setItem(`${BASE_KEY}:${id}`, JSON.stringify(base));
  } catch {
    // Without it the next sync keeps both versions of anything that differs.
    localStorage.removeItem(`${BASE_KEY}:${id}`);
  }
}

/** The file in the cloud can't be read; `message` says why. Nothing was changed. */
export class CloudFileError extends Error {}

function readCopy(text: string): CloudCopy {
  const parsed = parseBackup(text);
  if (!parsed.ok) throw new CloudFileError(parsed.reason);
  // Writing the file back without what couldn't be read would delete it.
  if (parsed.skipped) throw new CloudFileError(t("library.cloud.damaged"));
  const { copyId } = JSON.parse(text) as { copyId?: unknown };
  return { ...parsed.backup, copyId: typeof copyId === "string" ? copyId : "" };
}

export interface SyncResult {
  /** Labels in the cloud file now. */
  total: number;
  plan: MergePlan;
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
  if (templates.added.length + templates.updated.length + templates.copied.length > 0) {
    if (!storeBackupTemplates(templates.all)) throw new StorageFullError();
  }
}

/**
 * Syncs with `service`. `beforeMerge` is called once the file has arrived, to
 * save the open label's newest edits and say which label that is; null stops
 * the sync, for when they can't be saved.
 */
export async function syncWith(
  service: CloudService,
  token: string,
  beforeMerge: () => string | null,
  retry = true,
): Promise<SyncResult | null> {
  const file = await service.read(token);
  const remote = file ? readCopy(file.text) : null;

  // From here to the write nothing waits, so nothing can be edited in between.
  const openId = beforeMerge();
  if (openId === null) return null;
  const stored = loadBase(service.id);
  const base = stored && remote && stored.copyId === remote.copyId ? stored : EMPTY_BASE;
  const library = loadLibrary();
  const templateNames = new Set(loadUserTemplates().map((template) => template.doc.name));
  const local = backupFromStorage();
  // An untouched blank is not anyone's work; it stays here and goes nowhere.
  local.labels = local.labels.filter(
    ({ doc, dataset }) =>
      Object.hasOwn(base.labels, doc.id) ||
      remote?.labels.some((label) => label.doc.id === doc.id) ||
      !isUntouchedLabel(doc, dataset ?? { names: [], records: [] }),
  );
  const plan = planSync(local, remote, base, {
    openId,
    maxRemoved: TRASH_LIMIT,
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
      const base = t("library.name.imported", { name: template.doc.name });
      let name = base;
      for (let n = 2; templateNames.has(name); n++) name = `${base} ${n}`;
      templateNames.add(name);
      return { ...template, id: nextId("template"), doc: { ...template.doc, name } };
    },
  });
  applyHere(plan);

  const copyId = remote?.copyId || crypto.randomUUID();
  if (plan.changesCloud || !remote?.copyId) {
    const copy: CloudCopy = {
      ...local,
      labels: plan.labels.all,
      templates: plan.templates.all,
      copyId,
    };
    try {
      await service.write(token, JSON.stringify(copy), file);
    } catch (error) {
      // Another computer got in first: merge with what it wrote.
      if (retry && error instanceof CloudError && error.problem === "conflict") {
        return syncWith(service, token, beforeMerge, false);
      }
      throw error;
    }
  }
  saveBase(service.id, { ...plan.base, copyId });
  return { total: plan.labels.all.length, plan };
}
