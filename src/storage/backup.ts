/**
 * One-file backup of everything a person made: every label (with its place in
 * the list and its merge data) and their saved templates.
 *
 * Labels live in this browser's storage for this site only. Moving to another
 * browser, another computer, or the app's new address would otherwise mean
 * exporting and importing labels one at a time, and losing their data and the
 * templates on the way. A backup carries all of it in one .json file.
 *
 * Importing merges, the way importing one label does (planImport): nothing
 * already saved is ever overwritten. A label or template that is already here
 * exactly as it is in the backup is skipped; one whose id is taken by
 * something different comes in beside it, under a new id and a name saying it
 * was imported.
 *
 * Settings (printer, units, panel sizes) are left out on purpose: they belong
 * to the device, not to the work.
 */

import type { LabelDocument } from "../core/document.ts";
import { EMPTY_DATASET, type Dataset } from "../core/merge.ts";
import { nextId } from "../editor/operations.ts";
import { loadDataset, saveDataset } from "./dataset.ts";
import {
  loadLibrary,
  sortedEntries,
  StorageFullError,
  uniqueName,
  type Library,
} from "./library.ts";
import { migrate } from "./local.ts";
import { writeEvictingTrash } from "./trash.ts";
import { loadUserTemplates, parseUserTemplates, type UserTemplate } from "./userTemplates.ts";

/** Marks a file as a backup rather than a single label design. */
export const BACKUP_FORMAT = "no-bs-labels-backup";
export const BACKUP_VERSION = 1;

const LIBRARY_KEY = "label-designer:library";
const TEMPLATES_KEY = "label-designer:templates";

export interface BackupLabel {
  doc: LabelDocument;
  /** Epoch millis of the label's last save. */
  updatedAt: number;
  /** Present only when the label has merge data. */
  dataset?: Dataset;
}

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  /** ISO 8601. */
  exportedAt: string;
  /** In the order the list shows them. */
  labels: BackupLabel[];
  templates: UserTemplate[];
}

function hasData(dataset: Dataset): boolean {
  return dataset.names.length > 0 || dataset.records.length > 0;
}

/** A backup of the given library and templates. Pure, for tests. */
export function buildBackup(
  library: Library,
  datasetOf: (id: string) => Dataset,
  templates: readonly UserTemplate[],
  now: Date = new Date(),
): Backup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    labels: sortedEntries(library).map(({ doc, updatedAt }) => {
      const dataset = datasetOf(doc.id);
      return hasData(dataset) ? { doc, updatedAt, dataset } : { doc, updatedAt };
    }),
    templates: [...templates],
  };
}

/** A backup of everything in this browser's storage. */
export function backupFromStorage(now: Date = new Date()): Backup {
  return buildBackup(loadLibrary(), loadDataset, loadUserTemplates(), now);
}

/** `no-bs-labels-backup-2026-12-09.json`, dated in local time. */
export function backupFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `${BACKUP_FORMAT}-${day}.json`;
}

/** Download a backup of everything as one .json file. Returns how many labels it holds. */
export function downloadBackup(now: Date = new Date()): number {
  const backup = backupFromStorage(now);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = backupFileName(now);
  anchor.click();
  URL.revokeObjectURL(url);
  return backup.labels.length;
}

/** Whether `text` is a backup file (good or not), rather than a single label design. */
export function isBackupText(text: string): boolean {
  try {
    const raw: unknown = JSON.parse(text);
    return (
      typeof raw === "object" &&
      raw !== null &&
      (raw as { format?: unknown }).format === BACKUP_FORMAT
    );
  } catch {
    return false;
  }
}

export type BackupFileResult = { ok: true; backup: Backup } | { ok: false; reason: string };

function isDataset(value: unknown): value is Dataset {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<Dataset>;
  return (
    Array.isArray(candidate.names) &&
    candidate.names.every((n) => typeof n === "string") &&
    Array.isArray(candidate.records) &&
    candidate.records.every((r) => typeof r === "object" && r !== null && !Array.isArray(r))
  );
}

/**
 * Read a backup file, saying why when it is refused. Labels or templates that
 * fail validation are dropped and counted, not fatal: one damaged label must
 * not cost the rest.
 */
export function parseBackup(text: string): BackupFileResult & { skipped?: number } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return {
      ok: false,
      reason: "it is not a JSON file. Backups are the .json files made by Export all labels.",
    };
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, reason: "it is JSON, but not a backup." };
  }
  const file = raw as Record<string, unknown>;
  if (file.format !== BACKUP_FORMAT) {
    return Array.isArray(file.elements)
      ? {
          ok: false,
          reason: "it is a single label design, not a backup. Use Import label to open it.",
        }
      : { ok: false, reason: "it is JSON, but not a backup made by Export all labels." };
  }
  if (typeof file.version !== "number" || file.version > BACKUP_VERSION) {
    return {
      ok: false,
      reason: `it was made by a newer version of No BS Labels (backup format ${String(file.version)}; this one reads up to ${BACKUP_VERSION}). Reload the page to update, then try again.`,
    };
  }

  let skipped = 0;
  const labels: BackupLabel[] = [];
  for (const value of Array.isArray(file.labels) ? (file.labels as unknown[]) : []) {
    const item = (typeof value === "object" && value !== null ? value : {}) as Record<
      string,
      unknown
    >;
    const doc = migrate(item.doc);
    if (!doc) {
      skipped += 1;
      continue;
    }
    const label: BackupLabel = {
      doc,
      updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : 0,
    };
    if (isDataset(item.dataset) && hasData(item.dataset)) label.dataset = item.dataset;
    labels.push(label);
  }
  const rawTemplates = Array.isArray(file.templates) ? (file.templates as unknown[]) : [];
  const templates = parseUserTemplates(rawTemplates);
  skipped += rawTemplates.length - templates.length;

  return {
    ok: true,
    skipped,
    backup: {
      format: BACKUP_FORMAT,
      version: file.version,
      exportedAt: typeof file.exportedAt === "string" ? file.exportedAt : "",
      labels,
      templates,
    },
  };
}

/** What a backup import would do. Counts are for the notice afterwards. */
export interface BackupMergePlan {
  /** The library as it will be stored: what was there, plus the labels added. */
  library: Library;
  /** Merge data to store, keyed by the id the label is stored under. */
  datasets: { id: string; dataset: Dataset }[];
  templates: UserTemplate[];
  /** Ids of the labels added, in list order. */
  importedIds: string[];
  /** Labels added under their own id. */
  added: number;
  /** Labels added under a new id because a different label had theirs. */
  copied: number;
  /** Labels already here exactly as in the backup. */
  unchanged: number;
  templatesAdded: number;
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Plan merging `backup` into what is stored. Pure: the inputs are not changed.
 *
 * A label counts as already here only when both its design and its merge data
 * match; a label with the same design but different data comes in as a copy,
 * so neither set of data is lost. Added labels go to the end of the list, in
 * the backup's order.
 */
export function planBackupMerge(
  library: Library,
  datasetOf: (id: string) => Dataset,
  templates: readonly UserTemplate[],
  backup: Backup,
): BackupMergePlan {
  const next: Library = { ...library };
  const datasets: BackupMergePlan["datasets"] = [];
  const importedIds: string[] = [];
  let order =
    Object.values(library).reduce(
      (max, e) =>
        Number.isFinite(e.order) && e.order < Number.MAX_SAFE_INTEGER
          ? Math.max(max, e.order)
          : max,
      -1,
    ) + 1;
  let added = 0;
  let copied = 0;
  let unchanged = 0;

  for (const label of backup.labels) {
    const incomingData = label.dataset ?? EMPTY_DATASET;
    const existing = next[label.doc.id];
    let doc = label.doc;
    if (existing) {
      if (sameJson(existing.doc, label.doc) && sameJson(datasetOf(label.doc.id), incomingData)) {
        unchanged += 1;
        continue;
      }
      doc = {
        ...label.doc,
        id: nextId("doc"),
        name: uniqueName(next, `${label.doc.name || "Untitled label"} (imported)`),
      };
      copied += 1;
    } else {
      added += 1;
    }
    next[doc.id] = { doc, updatedAt: label.updatedAt, order };
    importedIds.push(doc.id);
    order += 1;
    if (hasData(incomingData)) datasets.push({ id: doc.id, dataset: incomingData });
  }

  const mergedTemplates = [...templates];
  let templatesAdded = 0;
  for (const template of backup.templates) {
    const existing = mergedTemplates.find((t) => t.id === template.id);
    if (existing && sameJson(existing, template)) continue;
    if (existing) {
      const names = new Set(mergedTemplates.map((t) => t.doc.name));
      let name = `${template.doc.name} (imported)`;
      for (let n = 2; names.has(name); n++) name = `${template.doc.name} (imported) ${n}`;
      mergedTemplates.push({ ...template, id: nextId("template"), doc: { ...template.doc, name } });
    } else {
      mergedTemplates.push(template);
    }
    templatesAdded += 1;
  }

  return {
    library: next,
    datasets,
    templates: mergedTemplates,
    importedIds,
    added,
    copied,
    unchanged,
    templatesAdded,
  };
}

function writeJson(key: string, value: unknown): boolean {
  return writeEvictingTrash(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  });
}

/**
 * Merge a backup into this browser's storage and say what happened.
 *
 * The labels go in one write, so a backup too big for the space left fails
 * whole, with StorageFullError, rather than half-imported. Merge data and
 * templates follow; a dataset that no longer fits is dropped as it is
 * anywhere else (saveDataset), and the label keeps its design.
 */
export function importBackup(backup: Backup): BackupMergePlan {
  const plan = planBackupMerge(loadLibrary(), loadDataset, loadUserTemplates(), backup);
  if (plan.added + plan.copied > 0 && !writeJson(LIBRARY_KEY, plan.library)) {
    throw new StorageFullError();
  }
  for (const { id, dataset } of plan.datasets) saveDataset(id, dataset);
  if (plan.templatesAdded > 0 && !writeJson(TEMPLATES_KEY, plan.templates)) {
    throw new StorageFullError();
  }
  return plan;
}

/** The notice after an import, so its wording is testable. */
export function backupImportMessage(
  plan: Pick<BackupMergePlan, "added" | "copied" | "unchanged" | "templatesAdded">,
  skipped = 0,
): string {
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const imported = plan.added + plan.copied;
  const parts: string[] = [];
  if (imported === 0 && plan.templatesAdded === 0) {
    parts.push("Everything in that backup is already here. Nothing changed.");
  } else {
    parts.push(
      `Imported ${plural(imported, "label", "labels")}${plan.templatesAdded > 0 ? ` and ${plural(plan.templatesAdded, "template", "templates")}` : ""}.`,
    );
    if (plan.copied > 0) {
      parts.push(
        plan.copied === 1
          ? "One came in as an “(imported)” copy beside a different label you already had; nothing was overwritten."
          : `${plan.copied} came in as “(imported)” copies beside different labels you already had; nothing was overwritten.`,
      );
    }
    if (plan.unchanged > 0) {
      parts.push(`${plural(plan.unchanged, "label was", "labels were")} already here.`);
    }
  }
  if (skipped > 0) {
    parts.push(
      `${plural(skipped, "item in the file could not be read and was", "items in the file could not be read and were")} left out.`,
    );
  }
  return parts.join(" ");
}
