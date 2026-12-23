/**
 * Bringing this browser's labels and a shared copy of them, in a folder or in
 * cloud storage, into step (docs/folder-sync.md).
 *
 * Every label carries a version: how many changes each computer has made to
 * it ("this one 3, that one 1"). A version that counts everything another one
 * does, and more, came after it. When neither does, both computers changed
 * the label without seeing the other's change. So:
 *
 * - The later version wins.
 * - Neither is later: both are kept, the other one as an "(imported)" copy.
 * - A deleted label leaves its version behind. It is deleted elsewhere too,
 *   unless it was changed there since.
 *
 * Versions, rather than "what changed since the last sync", because a folder
 * synced by Drive or Dropbox can hand back an old copy of the file, or drop
 * this computer's in favour of another's. An old version is then known to be
 * old, and a label missing from the file is only missing, not deleted.
 *
 * Pure: nothing here reads storage or the network.
 */

import type { Backup, BackupLabel } from "../storage/backup.ts";
import type { UserTemplate } from "../storage/userTemplates.ts";

/** Changes made to one label, counted by computer. */
export type Version = Readonly<Record<string, number>>;

/** The versions of one list in the shared copy, by id. */
export interface SharedVersions {
  items: Readonly<Record<string, Version>>;
  deleted: Readonly<Record<string, Version>>;
}

/** What this browser knew of one list after its last sync. */
export interface KnownVersions {
  /** `print`: the fingerprint of the content that had this version. */
  items: Readonly<Record<string, { version: Version; print: string }>>;
  deleted: Readonly<Record<string, Version>>;
}

export interface SyncBase {
  /** This browser's name in versions: random, and new whenever the rest is lost. */
  device: string;
  labels: KnownVersions;
  templates: KnownVersions;
}

const NOTHING = { items: {}, deleted: {} };

export const emptyBase = (device: string): SyncBase => ({
  device,
  labels: NOTHING,
  templates: NOTHING,
});

/** The shared copy: a backup, and the version of everything in it. */
export interface SharedCopy extends Pick<Backup, "labels" | "templates"> {
  versions: { labels: SharedVersions; templates: SharedVersions };
}

/** Deleted labels remembered, newest last: enough for years, and small in the file. */
const MAX_DELETED = 1000;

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

/** Whether `a` counts every change `b` does. */
const covers = (a: Version, b: Version): boolean =>
  Object.entries(b).every(([device, count]) => (a[device] ?? 0) >= count);

/** The version that counts every change either does. */
function join(a: Version, b: Version): Version {
  const out: Record<string, number> = { ...a };
  for (const [device, count] of Object.entries(b)) {
    out[device] = Math.max(out[device] ?? 0, count);
  }
  return out;
}

const own = <T>(record: Readonly<Record<string, T>>, id: string): T | undefined =>
  Object.hasOwn(record, id) ? record[id] : undefined;

/** What a sync does to one list. */
export interface MergedSet<T> {
  /** What the shared copy holds afterwards: this browser's order, then what came from there. */
  all: T[];
  /** To add here. */
  added: T[];
  /** To replace here with the newer version. */
  updated: T[];
  /** Added here beside a different version of the same thing. */
  copied: T[];
  /** Ids to delete here. */
  removed: string[];
  /** The versions of `all`, and of what was deleted. */
  versions: SharedVersions;
  /** For the next sync. */
  known: KnownVersions;
}

interface MergeRules<T> {
  device: string;
  idOf: (item: T) => string;
  fingerprint: (item: T) => string;
  /** The item under a new id and a name saying where it came from. */
  asCopy: (item: T) => T;
  /** Not deleted here yet, because it is in use: the open label. A later sync does. */
  inUse: (item: T) => boolean;
  /**
   * Most that can have been deleted here since the last sync. More are missing:
   * this browser lost them, and they come back from the shared copy.
   */
  maxDeleted: number;
}

function mergeSet<T>(
  local: readonly T[],
  remote: readonly T[],
  theirs: SharedVersions,
  base: KnownVersions,
  rules: MergeRules<T>,
): MergedSet<T> {
  const { device, idOf, fingerprint, asCopy, inUse, maxDeleted } = rules;
  const changed = (version: Version): Version => ({
    ...version,
    [device]: (version[device] ?? 0) + 1,
  });
  const there = new Map(remote.map((item) => [idOf(item), item]));
  const here = new Set(local.map(idOf));

  const all: T[] = [];
  const added: T[] = [];
  const updated: T[] = [];
  const copied: T[] = [];
  const removed: string[] = [];
  const items: Record<string, Version> = {};
  const known: Record<string, { version: Version; print: string }> = {};
  /** In use, so not deleted yet: still in this browser, no longer in the shared copy. */
  const waiting = new Set<string>();
  const keep = (item: T, version: Version) => {
    const id = idOf(item);
    all.push(item);
    items[id] = version;
    known[id] = { version, print: fingerprint(item) };
  };

  for (const item of local) {
    const id = idOf(item);
    const print = fingerprint(item);
    const before = own(base.items, id);
    const version =
      before?.print === print
        ? before.version
        : // Changed, new, or back from Recently deleted.
          changed(before?.version ?? own(base.deleted, id) ?? {});
    const other = there.get(id);
    const deleted = own(theirs.deleted, id);
    if (other) {
      const otherVersion = own(theirs.items, id) ?? {};
      const newer = covers(otherVersion, version);
      const older = covers(version, otherVersion);
      if (fingerprint(other) === print) {
        keep(item, join(version, otherVersion));
      } else if (newer && !older) {
        keep(other, otherVersion);
        updated.push(other);
      } else if (older && !newer) {
        keep(item, version);
      } else {
        const copy = asCopy(other);
        keep(item, changed(join(version, otherVersion)));
        keep(copy, changed({}));
        copied.push(copy);
      }
    } else if (deleted && covers(deleted, version)) {
      if (inUse(item)) {
        waiting.add(id);
        known[id] = { version, print };
      } else removed.push(id);
    } else {
      keep(item, deleted ? join(version, deleted) : version);
    }
  }

  const missing = Object.keys(base.items).filter((id) => !here.has(id));
  const deletedHere = missing.length <= maxDeleted ? missing : [];
  const deleted: Record<string, Version> = { ...theirs.deleted };
  const markDeleted = (id: string, version: Version) => {
    deleted[id] = join(own(deleted, id) ?? {}, version);
  };
  for (const [id, version] of Object.entries(base.deleted)) {
    if (!here.has(id)) markDeleted(id, version);
  }
  for (const id of deletedHere) markDeleted(id, changed(base.items[id]!.version));

  for (const item of remote) {
    const id = idOf(item);
    if (here.has(id)) continue;
    const version = own(theirs.items, id) ?? {};
    const gone = own(deleted, id);
    if (gone && covers(gone, version)) continue;
    keep(item, gone ? join(version, gone) : version);
    added.push(item);
  }

  for (const id of Object.keys(items)) delete deleted[id];
  const kept = Object.fromEntries(Object.entries(deleted).slice(-MAX_DELETED));
  return {
    all,
    added,
    updated,
    copied,
    removed,
    versions: { items, deleted: kept },
    known: {
      items: known,
      deleted: Object.fromEntries(Object.entries(kept).filter(([id]) => !waiting.has(id))),
    },
  };
}

export interface MergeOptions {
  /** The label open in the editor, which is not deleted under the person's hands. */
  openId: string;
  /** A new id and an "(imported)" name for a label or a template. */
  copyLabel: (label: BackupLabel) => BackupLabel;
  copyTemplate: (template: UserTemplate) => UserTemplate;
  /** See MergeRules. */
  maxDeleted: number;
}

export interface MergePlan {
  labels: MergedSet<BackupLabel>;
  templates: MergedSet<UserTemplate>;
  /** For the next sync. */
  base: SyncBase;
  /** Whether the shared copy has to be written. */
  changesShared: boolean;
}

/** Plan a sync. `remote` is null when there is no shared copy yet. */
export function planSync(
  local: Pick<Backup, "labels" | "templates">,
  remote: SharedCopy | null,
  base: SyncBase,
  options: MergeOptions,
): MergePlan {
  const { device } = base;
  const { maxDeleted } = options;
  const labels = mergeSet(
    local.labels,
    remote?.labels ?? [],
    remote?.versions.labels ?? NOTHING,
    base.labels,
    {
      device,
      idOf: (label) => label.doc.id,
      fingerprint: labelFingerprint,
      asCopy: options.copyLabel,
      inUse: (label) => label.doc.id === options.openId,
      maxDeleted,
    },
  );
  const templates = mergeSet(
    local.templates,
    remote?.templates ?? [],
    remote?.versions.templates ?? NOTHING,
    base.templates,
    {
      device,
      idOf: (template) => template.id,
      fingerprint: templateFingerprint,
      asCopy: options.copyTemplate,
      inUse: () => false,
      maxDeleted,
    },
  );
  const contents = (
    copy: Pick<Backup, "labels" | "templates">,
    versions: SharedCopy["versions"],
  ): string =>
    canonical({
      versions,
      labels: Object.fromEntries(copy.labels.map((each) => [each.doc.id, labelFingerprint(each)])),
      templates: Object.fromEntries(
        copy.templates.map((each) => [each.id, templateFingerprint(each)]),
      ),
    });
  const after = contents(
    { labels: labels.all, templates: templates.all },
    { labels: labels.versions, templates: templates.versions },
  );
  return {
    labels,
    templates,
    base: { device, labels: labels.known, templates: templates.known },
    changesShared: remote === null || after !== contents(remote, remote.versions),
  };
}
