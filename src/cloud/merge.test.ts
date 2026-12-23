import { describe, expect, it } from "vite-plus/test";

import { createDocument } from "../editor/operations.ts";
import type { BackupLabel } from "../storage/backup.ts";
import { EMPTY_BASE, labelFingerprint, planSync, type MergePlan, type SyncBase } from "./merge.ts";

function label(id: string, name = id): BackupLabel {
  return { doc: { ...createDocument(), id, name }, updatedAt: 1 };
}

const sync = (
  here: BackupLabel[],
  there: BackupLabel[] | null,
  base: SyncBase = EMPTY_BASE,
  openId = "",
): MergePlan =>
  planSync({ labels: here, templates: [] }, there && { labels: there, templates: [] }, base, {
    openId,
    copyLabel: (l) => ({ ...l, doc: { ...l.doc, id: `${l.doc.id}-copy` } }),
    copyTemplate: (template) => template,
    maxRemoved: 3,
  });

const names = (labels: readonly BackupLabel[]) => labels.map((l) => l.doc.name);
const baseOf = (...labels: BackupLabel[]): SyncBase => sync(labels, null).base;

describe("planSync", () => {
  it("puts everything in a new cloud file", () => {
    const plan = sync([label("a"), label("b")], null);
    expect(names(plan.labels.all)).toEqual(["a", "b"]);
    expect(plan.changesCloud).toBe(true);
  });

  it("brings another computer's labels here and keeps both sets there", () => {
    const plan = sync([label("a")], [label("b")]);
    expect(names(plan.labels.all)).toEqual(["a", "b"]);
    expect(names(plan.labels.added)).toEqual(["b"]);
  });

  it("does nothing when both sides agree", () => {
    const plan = sync([label("a")], [label("a")], baseOf(label("a")));
    expect(plan.changesCloud).toBe(false);
    expect(plan.labels).toMatchObject({ added: [], updated: [], copied: [], removed: [] });
  });

  it("takes the side that changed", () => {
    const base = baseOf(label("a", "old"));
    const theirs = sync([label("a", "old")], [label("a", "new")], base);
    expect(names(theirs.labels.updated)).toEqual(["new"]);
    expect(theirs.changesCloud).toBe(false);

    const mine = sync([label("a", "new")], [label("a", "old")], base);
    expect(names(mine.labels.all)).toEqual(["new"]);
    expect(mine.labels.updated).toEqual([]);
    expect(mine.changesCloud).toBe(true);
  });

  it("keeps both when both changed, or when there was no sync to compare with", () => {
    for (const base of [baseOf(label("a", "old")), EMPTY_BASE]) {
      const plan = sync([label("a", "mine")], [label("a", "theirs")], base);
      expect(names(plan.labels.all)).toEqual(["mine", "theirs"]);
      expect(plan.labels.all.map((l) => l.doc.id)).toEqual(["a", "a-copy"]);
      expect(plan.labels.updated).toEqual([]);
    }
  });

  it("carries a delete over, unless the other side changed the label", () => {
    const base = baseOf(label("a", "old"), label("b"));
    expect(names(sync([label("b")], [label("a", "old"), label("b")], base).labels.all)).toEqual([
      "b",
    ]);
    expect(sync([label("a", "old"), label("b")], [label("b")], base).labels.removed).toEqual(["a"]);

    expect(names(sync([], [label("a", "new")], base).labels.added)).toEqual(["new"]);
    const edited = sync([label("a", "new")], [label("b")], base);
    expect(edited.labels.removed).toEqual([]);
    expect(names(edited.labels.all)).toContain("new");
  });

  it("never deletes the open label, or anything when the cloud file is gone", () => {
    const base = baseOf(label("a"));
    expect(sync([label("a")], [], base, "a").labels.removed).toEqual([]);
    const gone = sync([label("a")], null, base);
    expect(gone.labels.removed).toEqual([]);
    expect(names(gone.labels.all)).toEqual(["a"]);
  });

  it("keeps everything when more are missing than Recently deleted could hold", () => {
    const many = ["a", "b", "c", "d"].map((id) => label(id));
    const plan = sync(many, [], baseOf(...many));
    expect(plan.labels.removed).toEqual([]);
    expect(plan.labels.all).toHaveLength(4);
  });

  it("settles: a second computer, and then the first, end with the same labels", () => {
    const start = [label("a", "old")];
    const base = baseOf(...start);
    const one = sync([label("a", "one")], start, base);
    const two = sync([label("a", "two")], one.labels.all, base);
    const again = sync(one.labels.all, two.labels.all, one.base);
    expect(names(again.labels.all)).toEqual(names(two.labels.all));
    expect(again.changesCloud).toBe(false);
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
