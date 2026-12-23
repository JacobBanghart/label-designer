/**
 * Bringing this browser's labels and a copy in the person's own cloud storage
 * into step (docs/cloud-sync.md).
 *
 * Three versions of each label are compared: the one here, the one in the
 * cloud file, and the one both had after the last sync (its fingerprint, the
 * `base`). That tells an edit made here from one made on another computer,
 * and a label deleted from one never seen. The rules, in order of care:
 *
 * - Changed on one side only: that version wins.
 * - Changed on both: both are kept, the cloud's as an "(imported)" copy.
 * - Deleted on one side and unchanged on the other: deleted. Changed on the
 *   other: kept.
 *
 * Pure: nothing here reads storage or the network.
 */

import type { Backup, BackupLabel } from "../storage/backup.ts";
import type { UserTemplate } from "../storage/userTemplates.ts";

/** Fingerprints of what both sides held after the last sync, by label or template id. */
export interface SyncBase {
  labels: Readonly<Record<string, string>>;
  templates: Readonly<Record<string, string>>;
}

export const EMPTY_BASE: SyncBase = { labels: {}, templates: {} };

/** JSON with every object's keys sorted, so equal content gives equal text whatever wrote it. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    typeof inner === "object" && inner !== null && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : inner,
  );
}

/** A 53-bit hash (cyrb53): enough to tell two versions of one label apart. */
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** What makes two copies of a label the same: its design and data, not when it was saved. */
export function labelFingerprint({ doc, dataset }: BackupLabel): string {
  return hash(canonical({ doc, dataset: dataset ?? null }));
}

export function templateFingerprint({ doc, variables }: UserTemplate): string {
  return hash(canonical({ doc, variables }));
}

/** What a sync does to one list. */
export interface MergedSet<T> {
  /** What both sides hold afterwards: this browser's order, then what came from the cloud. */
  all: T[];
  /** To add here. */
  added: T[];
  /** To replace here with the cloud's newer version. */
  updated: T[];
  /** Added here beside a different version of the same thing. */
  copied: T[];
  /** Ids to delete here. */
  removed: string[];
}

interface MergeRules<T> {
  idOf: (item: T) => string;
  fingerprint: (item: T) => string;
  /** The item under a new id and a name saying where it came from. */
  asCopy: (item: T) => T;
  /** Never deleted here, whatever happened elsewhere: the open label, say. */
  keepHere: (item: T) => boolean;
  /** Most to delete here in one sync; when more are missing from the cloud, none are. */
  maxRemoved: number;
}

function mergeSet<T>(
  local: readonly T[],
  remote: readonly T[],
  base: Readonly<Record<string, string>>,
  rules: MergeRules<T>,
): MergedSet<T> {
  const { idOf, fingerprint, asCopy, keepHere, maxRemoved } = rules;
  const theirs = new Map(remote.map((item) => [idOf(item), item]));
  const mine = new Set(local.map(idOf));
  const baseOf = (id: string) => (Object.hasOwn(base, id) ? base[id] : undefined);

  const goneElsewhere = new Set(
    local
      .filter((item) => !theirs.has(idOf(item)) && !keepHere(item))
      .filter((item) => baseOf(idOf(item)) === fingerprint(item))
      .map(idOf),
  );
  // Not how anyone deletes labels: more likely the cloud file was damaged or replaced.
  if (goneElsewhere.size > maxRemoved) goneElsewhere.clear();

  const out: MergedSet<T> = {
    all: [],
    added: [],
    updated: [],
    copied: [],
    removed: [...goneElsewhere],
  };
  for (const item of local) {
    const id = idOf(item);
    if (goneElsewhere.has(id)) continue;
    const other = theirs.get(id);
    const here = fingerprint(item);
    const there = other && fingerprint(other);
    if (!other || here === there || there === baseOf(id)) {
      out.all.push(item);
    } else if (here === baseOf(id)) {
      out.all.push(other);
      out.updated.push(other);
    } else {
      const copy = asCopy(other);
      out.all.push(item, copy);
      out.copied.push(copy);
    }
  }
  for (const item of remote) {
    const id = idOf(item);
    // Known from the last sync, unchanged there and gone here: deleted here.
    if (mine.has(id) || baseOf(id) === fingerprint(item)) continue;
    out.all.push(item);
    out.added.push(item);
  }
  return out;
}

export interface MergeOptions {
  /** The label open in the editor, which is not deleted under the person's hands. */
  openId: string;
  /** A new id and an "(imported)" name for a label or a template. */
  copyLabel: (label: BackupLabel) => BackupLabel;
  copyTemplate: (template: UserTemplate) => UserTemplate;
  /** How many labels Recently deleted holds. */
  maxRemoved: number;
}

export interface MergePlan {
  labels: MergedSet<BackupLabel>;
  templates: MergedSet<UserTemplate>;
  /** For the next sync, once this one is in the cloud. */
  base: SyncBase;
  /** Whether the cloud file has to be written. */
  changesCloud: boolean;
}

const byId = <T>(items: readonly T[], idOf: (item: T) => string, print: (item: T) => string) =>
  Object.fromEntries(items.map((item) => [idOf(item), print(item)]));

/** Plan a sync. `remote` is null when there is no cloud file yet, and then nothing is deleted. */
export function planSync(
  local: Pick<Backup, "labels" | "templates">,
  remote: Pick<Backup, "labels" | "templates"> | null,
  lastBase: SyncBase,
  options: MergeOptions,
): MergePlan {
  const base = remote ? lastBase : EMPTY_BASE;
  const labels = mergeSet(local.labels, remote?.labels ?? [], base.labels, {
    idOf: (label) => label.doc.id,
    fingerprint: labelFingerprint,
    asCopy: options.copyLabel,
    keepHere: (label) => label.doc.id === options.openId,
    maxRemoved: options.maxRemoved,
  });
  const templates = mergeSet(local.templates, remote?.templates ?? [], base.templates, {
    idOf: (template) => template.id,
    fingerprint: templateFingerprint,
    asCopy: options.copyTemplate,
    // Deleted templates have no Recently deleted to come back from.
    keepHere: () => true,
    maxRemoved: 0,
  });
  const next: SyncBase = {
    labels: byId(labels.all, (label) => label.doc.id, labelFingerprint),
    templates: byId(templates.all, (template) => template.id, templateFingerprint),
  };
  const there: SyncBase = {
    labels: byId(remote?.labels ?? [], (label) => label.doc.id, labelFingerprint),
    templates: byId(remote?.templates ?? [], (template) => template.id, templateFingerprint),
  };
  return {
    labels,
    templates,
    base: next,
    changesCloud: remote === null || canonical(next) !== canonical(there),
  };
}
