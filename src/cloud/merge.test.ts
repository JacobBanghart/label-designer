import { describe, expect, it } from "vite-plus/test";

import { createDocument } from "../editor/operations.ts";
import type { BackupLabel } from "../storage/backup.ts";
import {
  emptyBase,
  labelFingerprint,
  planSync,
  type MergePlan,
  type SharedCopy,
  type SyncBase,
} from "./merge.ts";

function label(id: string, name = id): BackupLabel {
  return { doc: { ...createDocument(), id, name }, updatedAt: 1 };
}

let copies = 0;

/** A browser with its labels, syncing with a file as src/cloud/sync.ts does. */
class Computer {
  labels = new Map<string, BackupLabel>();
  base: SyncBase;
  open = "";
  maxDeleted = 10;
  constructor(name: string) {
    this.base = emptyBase(name);
  }
  set(id: string, name = id) {
    this.labels.set(id, label(id, name));
    return this;
  }
  delete(...ids: string[]) {
    for (const id of ids) this.labels.delete(id);
  }
  names() {
    return [...this.labels.values()].map((l) => l.doc.name).sort();
  }
  sync(file: SharedFile): MergePlan {
    const plan = planSync(
      { labels: [...this.labels.values()], templates: [] },
      file.copy,
      this.base,
      {
        openId: this.open,
        copyLabel: (l) => ({
          ...l,
          doc: { ...l.doc, id: `copy${++copies}`, name: `${l.doc.name} (imported)` },
        }),
        copyTemplate: (template) => template,
        maxDeleted: this.maxDeleted,
      },
    );
    const { added, updated, copied, removed } = plan.labels;
    for (const l of [...added, ...updated, ...copied]) this.labels.set(l.doc.id, l);
    this.delete(...removed);
    this.base = structuredClone(plan.base);
    if (plan.changesShared) {
      file.writes++;
      file.copy = structuredClone({
        labels: plan.labels.all,
        templates: plan.templates.all,
        versions: { labels: plan.labels.versions, templates: plan.templates.versions },
      });
    }
    return plan;
  }
}
class SharedFile {
  copy: SharedCopy | null = null;
  writes = 0;
  names() {
    return (this.copy?.labels ?? []).map((l) => l.doc.name).sort();
  }
}

/** Two computers that both have label "a" and "b", in step. */
function pair() {
  const file = new SharedFile();
  const one = new Computer("one").set("a").set("b");
  const two = new Computer("two");
  one.sync(file);
  two.sync(file);
  return { file, one, two };
}

/** Syncs both in turn until nothing changes, and checks that it settles. */
function settle(file: SharedFile, ...computers: Computer[]) {
  for (let round = 0; round < 4; round++) for (const each of computers) each.sync(file);
  const { writes } = file;
  for (const each of computers) {
    const { labels, changesShared } = each.sync(file);
    expect(changesShared).toBe(false);
    expect([labels.added, labels.updated, labels.copied, labels.removed].flat()).toEqual([]);
  }
  expect(file.writes).toBe(writes);
}

describe("planSync", () => {
  it("puts everything in a new file, and brings it to another computer", () => {
    const { file, one, two } = pair();
    expect(file.names()).toEqual(["a", "b"]);
    expect(two.names()).toEqual(["a", "b"]);
    two.set("c");
    settle(file, two, one);
    expect(one.names()).toEqual(["a", "b", "c"]);
  });

  it("takes the later version, in both directions, more than once", () => {
    const { file, one, two } = pair();
    for (const [editor, other] of [
      [one, two],
      [two, one],
      [one, two],
    ] as const) {
      editor.set("a", `by ${editor.base.device}`);
      editor.sync(file);
      expect(other.sync(file).labels.updated).toHaveLength(1);
      expect(other.names()).toEqual(editor.names());
    }
    settle(file, one, two);
  });

  it("carries a change back to how it was before", () => {
    const { file, one, two } = pair();
    one.set("a", "new");
    settle(file, one, two);
    one.set("a", "a");
    settle(file, one, two);
    expect(two.names()).toEqual(["a", "b"]);
  });

  it("keeps both when each changed it without seeing the other's change", () => {
    const { file, one, two } = pair();
    one.set("a", "mine");
    two.set("a", "yours");
    settle(file, one, two);
    expect(one.names()).toEqual(
      ["b", "mine", "yours"].map((n) => (n === "mine" ? "mine (imported)" : n)),
    );
    expect(two.names()).toEqual(one.names());
  });

  it("keeps one when both have the same label from before the first sync", () => {
    const file = new SharedFile();
    const one = new Computer("one").set("a").set("b", "old");
    const two = new Computer("two").set("a").set("b", "new");
    settle(file, one, two);
    expect(one.names()).toEqual(["a", "new", "old (imported)"]);
    expect(two.names()).toEqual(one.names());
  });

  it("carries a delete over, unless it was changed there", () => {
    const { file, one, two } = pair();
    one.delete("a", "b");
    two.set("b", "edited");
    settle(file, one, two);
    expect(one.names()).toEqual(["edited"]);
    expect(two.names()).toEqual(["edited"]);
  });

  it("brings a label back everywhere when its delete is undone", () => {
    const { file, one, two } = pair();
    const kept = one.labels.get("a")!;
    one.delete("a");
    settle(file, one, two);
    expect(two.names()).toEqual(["b"]);
    one.labels.set("a", kept);
    settle(file, two, one);
    expect(one.names()).toEqual(["a", "b"]);
    expect(two.names()).toEqual(["a", "b"]);
  });

  it("deletes the open label only once it is closed, and doesn't bring it back", () => {
    const { file, one, two } = pair();
    two.open = "a";
    one.delete("a");
    one.sync(file);
    two.sync(file);
    expect(two.names()).toEqual(["a", "b"]);
    settle(file, one, two);
    expect(one.names()).toEqual(["b"]);
    two.open = "";
    settle(file, two, one);
    expect(two.names()).toEqual(["b"]);

    // Edited while it was open: that is a reason to keep it.
    two.open = "b";
    one.delete("b");
    one.sync(file);
    two.sync(file);
    two.set("b", "edited");
    settle(file, two, one);
    expect(one.names()).toEqual(["edited"]);
  });

  it("puts labels back in a file that lost them, rather than deleting them here", () => {
    const { file, one, two } = pair();
    file.copy = { labels: [], templates: [], versions: file.copy!.versions };
    one.sync(file);
    expect(one.names()).toEqual(["a", "b"]);
    file.copy = null;
    settle(file, two, one);
    expect(file.names()).toEqual(["a", "b"]);
  });

  it("doesn't take labels this browser lost for deleted", () => {
    const { file, one, two } = pair();
    one.maxDeleted = 1;
    one.delete("a", "b");
    settle(file, one, two);
    expect(one.names()).toEqual(["a", "b"]);
    expect(two.names()).toEqual(["a", "b"]);
  });

  // Drive and Dropbox pick one computer's file when both wrote one.
  describe("when the folder's own sync brings back an older file", () => {
    it("knows its own version is newer", () => {
      const { file, one, two } = pair();
      const old = structuredClone(file.copy);
      one.set("a", "newer").set("c").delete("b");
      one.sync(file);
      file.copy = old;
      settle(file, one, two);
      expect(one.names()).toEqual(["c", "newer"]);
      expect(two.names()).toEqual(["c", "newer"]);
    });

    it("loses nothing when both wrote at once", () => {
      const { file, one, two } = pair();
      const other = new SharedFile();
      other.copy = structuredClone(file.copy);
      one.set("a", "from one").set("c");
      two.set("a", "from two").set("d");
      one.sync(file);
      two.sync(other);
      file.copy = other.copy;
      settle(file, one, two);
      expect(one.names()).toEqual(["b", "c", "d", "from one", "from two (imported)"]);
      expect(two.names()).toEqual(one.names());
    });
  });
});

describe("labelFingerprint", () => {
  it("ignores key order and the save time, not the data", () => {
    const a = label("a");
    const reordered = Object.fromEntries(Object.entries(a.doc).reverse()) as typeof a.doc;
    expect(labelFingerprint({ doc: reordered, updatedAt: 9 })).toBe(labelFingerprint(a));
    const dataset = { names: ["x"], records: [{ x: "1" }] };
    expect(labelFingerprint({ ...a, dataset })).not.toBe(labelFingerprint(a));
  });
});
