import { beforeEach, describe, expect, it } from "vite-plus/test";

import { SCHEMA_VERSION, type LabelDocument } from "../core/document.ts";
import { DPI } from "../core/units.ts";
import {
  loadActive,
  loadLibrary,
  parseLibrary,
  planImport,
  removeFromLibrary,
  restoreLabel,
  saveToLibrary,
  setActiveId,
  snapshotLabel,
  sortedEntries,
  takePlaceOf,
  uniqueName,
} from "./library.ts";
import { loadDataset, saveDataset } from "./dataset.ts";

/** Minimal in-memory localStorage; these tests run in the node environment. */
function installStorage() {
  const store = new Map<string, string>();
  const mock: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => [...store.keys()][index] ?? null,
    removeItem: (key) => void store.delete(key),
    setItem: (key, value) => void store.set(key, value),
  };
  globalThis.localStorage = mock;
  return store;
}

function doc(id: string, name = id): LabelDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    name,
    sizeId: "4x6",
    orientation: "portrait",
    dpi: DPI,
    elements: [],
  };
}

let store: Map<string, string>;
beforeEach(() => {
  store = installStorage();
});

describe("saveToLibrary", () => {
  it("stores a document and makes it active", () => {
    saveToLibrary(doc("a"));

    expect(Object.keys(loadLibrary())).toEqual(["a"]);
    expect(loadActive()?.id).toBe("a");
  });

  it("keeps several documents side by side", () => {
    saveToLibrary(doc("a"));
    saveToLibrary(doc("b"));

    expect(Object.keys(loadLibrary()).sort()).toEqual(["a", "b"]);
  });

  it("keeps the updated time of a label saved again unchanged", () => {
    saveToLibrary(doc("a"));
    const raw = JSON.parse(store.get("label-designer:library")!);
    raw.a.updatedAt = 1000;
    store.set("label-designer:library", JSON.stringify(raw));

    saveToLibrary(doc("a"));
    expect(loadLibrary().a!.updatedAt).toBe(1000);

    saveToLibrary(doc("a", "edited"));
    expect(loadLibrary().a!.updatedAt).toBeGreaterThan(1000);
  });

  it("overwrites in place rather than duplicating", () => {
    saveToLibrary(doc("a", "first"));
    saveToLibrary(doc("a", "renamed"));

    const library = loadLibrary();
    expect(Object.keys(library)).toEqual(["a"]);
    expect(library.a!.doc.name).toBe("renamed");
  });
});

describe("legacy import", () => {
  it("adopts a pre-library document so upgrading does not look like data loss", () => {
    store.set("label-designer:current", JSON.stringify(doc("old", "Old label")));

    const library = loadLibrary();

    expect(Object.keys(library)).toEqual(["old"]);
    expect(loadActive()?.name).toBe("Old label");
  });

  it("keeps the legacy document alongside newly created ones", () => {
    store.set("label-designer:current", JSON.stringify(doc("old")));
    saveToLibrary(doc("a"));

    // Creating a new label must not discard the pre-upgrade one.
    expect(Object.keys(loadLibrary()).sort()).toEqual(["a", "old"]);
  });

  it("never resurrects the legacy document after it is deleted", () => {
    store.set("label-designer:current", JSON.stringify(doc("old")));
    loadLibrary(); // performs the import

    removeFromLibrary("old");

    // The legacy key is still in storage; deleting everything must not bring
    // it back from the dead on the next load.
    expect(Object.keys(loadLibrary())).toEqual([]);
    expect(loadActive()).toBeNull();
  });
});

describe("removeFromLibrary", () => {
  it("deletes the entry", () => {
    saveToLibrary(doc("a"));
    saveToLibrary(doc("b"));

    removeFromLibrary("a");

    expect(Object.keys(loadLibrary())).toEqual(["b"]);
  });

  it("moves the active document on when the active one is deleted", () => {
    saveToLibrary(doc("a"));
    saveToLibrary(doc("b"));
    setActiveId("b");

    removeFromLibrary("b");

    expect(loadActive()?.id).toBe("a");
  });

  it("deletes the label's merge data with it", () => {
    saveToLibrary(doc("a"));
    saveToLibrary(doc("b"));
    saveDataset("a", { names: ["sku"], records: [{ sku: "1" }] });
    saveDataset("b", { names: ["sku"], records: [{ sku: "2" }] });

    removeFromLibrary("a");

    expect(loadDataset("a").records).toEqual([]);
    expect(loadDataset("b").records).toEqual([{ sku: "2" }]);
  });

  it("leaves nothing active when the last label goes", () => {
    saveToLibrary(doc("a"));

    removeFromLibrary("a");

    expect(loadActive()).toBeNull();
  });
});

/*
 * Deleting a label was permanent in one click. The snapshot taken before the
 * delete is what Undo puts back.
 */
describe("snapshotLabel / restoreLabel", () => {
  it("brings a deleted label back in its old place, with its data", () => {
    saveToLibrary(doc("a"));
    saveToLibrary(doc("b"));
    saveToLibrary(doc("c"));
    saveDataset("b", { names: ["sku"], records: [{ sku: "2" }] });

    const snapshot = snapshotLabel("b");
    removeFromLibrary("b");
    expect(sortedEntries(loadLibrary()).map((e) => e.doc.id)).toEqual(["a", "c"]);

    restoreLabel(snapshot!);

    expect(sortedEntries(loadLibrary()).map((e) => e.doc.id)).toEqual(["a", "b", "c"]);
    expect(loadLibrary().b?.doc).toEqual(doc("b"));
    expect(loadDataset("b").records).toEqual([{ sku: "2" }]);
  });

  it("has nothing to snapshot for an unknown id", () => {
    expect(snapshotLabel("missing")).toBeNull();
  });
});

describe("takePlaceOf", () => {
  it("puts the new label where the blank one was, and drops the blank one", () => {
    saveToLibrary(doc("a"));
    saveToLibrary(doc("blank", "Untitled label 1"));
    saveToLibrary(doc("c"));
    saveDataset("blank", { names: ["x"], records: [] });
    saveToLibrary(doc("imported"));

    const library = takePlaceOf("imported", "blank");

    expect(sortedEntries(library).map((e) => e.doc.id)).toEqual(["a", "imported", "c"]);
    expect(loadLibrary().blank).toBeUndefined();
    expect(loadDataset("blank")).toEqual({ names: [], records: [] });
  });

  it("does nothing to a label asked to replace itself", () => {
    saveToLibrary(doc("a"));
    expect(Object.keys(takePlaceOf("a", "a"))).toEqual(["a"]);
  });
});

describe("loadActive", () => {
  it("falls back to the newest label when the active id is stale", () => {
    saveToLibrary(doc("a"));
    saveToLibrary(doc("b"));
    // Point at something that no longer exists.
    store.set("label-designer:active", JSON.stringify("ghost"));

    // Must not start blank on top of existing work.
    expect(loadActive()).not.toBeNull();
  });

  it("returns null for an empty library", () => {
    expect(loadActive()).toBeNull();
  });
});

describe("parseLibrary", () => {
  it("drops corrupt entries instead of failing the whole library", () => {
    const library = parseLibrary({
      good: { doc: doc("good"), updatedAt: 1, order: 0 },
      bad: { doc: { nonsense: true }, updatedAt: 2, order: 1 },
      alsoBad: "not an object",
    });

    expect(Object.keys(library)).toEqual(["good"]);
  });

  it("survives a non-object payload", () => {
    expect(parseLibrary(null)).toEqual({});
    expect(parseLibrary("garbage")).toEqual({});
  });
});

describe("sortedEntries", () => {
  it("orders by explicit position, not recency", () => {
    const library = {
      a: { doc: doc("a"), updatedAt: 100, order: 2 },
      b: { doc: doc("b"), updatedAt: 300, order: 0 },
      c: { doc: doc("c"), updatedAt: 200, order: 1 },
    };

    expect(sortedEntries(library).map((entry) => entry.doc.id)).toEqual(["b", "c", "a"]);
  });
});

describe("order backfill", () => {
  it("gives pre-ordering entries stable positions on first read", () => {
    // Entries written before ordering existed have no `order` at all.
    store.set(
      "label-designer:library",
      JSON.stringify({
        b: { doc: doc("b", "Beta"), updatedAt: 1 },
        a: { doc: doc("a", "Alpha"), updatedAt: 2 },
      }),
    );

    const library = loadLibrary();

    // Deterministic, by name, not by object key order.
    expect(library.a!.order).toBe(0);
    expect(library.b!.order).toBe(1);
  });

  it("persists the backfill so the order does not shift on the next read", () => {
    store.set(
      "label-designer:library",
      JSON.stringify({
        z: { doc: doc("z", "Zulu"), updatedAt: 1 },
        m: { doc: doc("m", "Mike"), updatedAt: 2 },
      }),
    );

    const first = sortedEntries(loadLibrary()).map((e) => e.doc.id);
    // Renaming would change a name-based sort but must not move a backfilled one.
    saveToLibrary({ ...doc("m", "Alpha") });
    const second = sortedEntries(loadLibrary()).map((e) => e.doc.id);

    expect(second).toEqual(first);
  });

  it("keeps positions that already exist", () => {
    store.set(
      "label-designer:library",
      JSON.stringify({
        first: { doc: doc("first"), updatedAt: 1, order: 0 },
        legacy: { doc: doc("legacy"), updatedAt: 1 },
      }),
    );

    const library = loadLibrary();

    expect(library.first!.order).toBe(0);
    // Appended after, not interleaved.
    expect(library.legacy!.order).toBe(1);
  });
});

describe("uniqueName", () => {
  it("keeps a free name and numbers a taken one", () => {
    saveToLibrary(doc("a", "Shipping copy"));
    saveToLibrary(doc("b", "Shipping copy 2"));
    const library = loadLibrary();

    expect(uniqueName(library, "Bins copy")).toBe("Bins copy");
    expect(uniqueName(library, "Shipping copy")).toBe("Shipping copy 3");
  });
});

describe("planImport", () => {
  it("adds a design whose id is new as it is", () => {
    saveToLibrary(doc("a"));
    expect(planImport(loadLibrary(), doc("b"))).toEqual({ kind: "new", doc: doc("b") });
  });

  it("opens rather than doubles a design that is already saved unchanged", () => {
    saveToLibrary(doc("a", "Shipping"));
    const plan = planImport(loadLibrary(), doc("a", "Shipping"));
    expect(plan.kind).toBe("same");
    expect(plan.doc.id).toBe("a");
  });

  // It used to load under the clashing id, and autosave then replaced the
  // saved label -- even the one open -- with the file's contents.
  it("never replaces a saved label that shares its id", () => {
    saveToLibrary(doc("a", "Shipping"));
    const changed = { ...doc("a", "Shipping"), sizeId: "2x1" as const };

    const plan = planImport(loadLibrary(), changed);

    expect(plan.kind).toBe("copy");
    expect(plan.doc.id).not.toBe("a");
    expect(plan.doc.name).toBe("Shipping (imported)");
    expect(plan.doc.sizeId).toBe("2x1");
    expect(loadLibrary().a?.doc).toEqual(doc("a", "Shipping"));
  });

  it("numbers repeated imports of the same clashing file", () => {
    saveToLibrary(doc("a", "Shipping"));
    saveToLibrary(doc("b", "Shipping (imported)"));
    const plan = planImport(loadLibrary(), { ...doc("a", "Shipping"), dpi: 300 });
    expect(plan.doc.name).toBe("Shipping (imported) 2");
  });

  // A label link with data: the saved label's own data must not be replaced.
  it("copies an unchanged design whose incoming data differs from the saved label's", () => {
    saveToLibrary(doc("a", "Shipping"));
    expect(planImport(loadLibrary(), doc("a", "Shipping"), () => true).kind).toBe("same");
    const plan = planImport(loadLibrary(), doc("a", "Shipping"), () => false);
    expect(plan.kind).toBe("copy");
    expect(plan.doc.id).not.toBe("a");
  });
});
