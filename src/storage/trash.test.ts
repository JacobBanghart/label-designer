import { beforeEach, describe, expect, it } from "vite-plus/test";

import { SCHEMA_VERSION, type LabelDocument } from "../core/document.ts";
import { DPI } from "../core/units.ts";
import {
  loadLibrary,
  placeAfter,
  removeFromLibrary,
  restoreLabel,
  saveToLibrary,
  snapshotFromTrash,
  snapshotLabel,
  sortedEntries,
  StorageFullError,
} from "./library.ts";
import { loadDataset, saveDataset } from "./dataset.ts";
import {
  loadTrash,
  parseTrash,
  pushToTrash,
  removeFromTrash,
  TRASH_LIMIT,
  type TrashItem,
} from "./trash.ts";

/**
 * In-memory localStorage with a quota on the total characters stored, like the
 * real ~5MB one, so eviction can be tested.
 */
function installStorage(quota = Infinity) {
  const store = new Map<string, string>();
  const used = () => [...store].reduce((n, [k, v]) => n + k.length + v.length, 0);
  const mock: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => [...store.keys()][index] ?? null,
    removeItem: (key) => void store.delete(key),
    setItem: (key, value) => {
      const before = store.get(key);
      const growth =
        key.length + value.length - (before === undefined ? 0 : key.length + before.length);
      if (used() + growth > quota) throw new DOMException("full", "QuotaExceededError");
      store.set(key, value);
    },
  };
  globalThis.localStorage = mock;
  return store;
}

function doc(id: string, name = id, padding = ""): LabelDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    name: name + padding,
    sizeId: "4x6",
    orientation: "portrait",
    dpi: DPI,
    elements: [],
  };
}

function item(id: string, deletedAt: number, padding = ""): TrashItem {
  return {
    entry: { doc: doc(id, id, padding), updatedAt: 1, order: 0 },
    dataset: { names: ["n"], records: [{ n: id }] },
    deletedAt,
  };
}

const ids = (items: readonly TrashItem[]) => items.map((t) => t.entry.doc.id);

beforeEach(() => {
  installStorage();
});

describe("pushToTrash", () => {
  it("keeps deleted labels newest first, with their data", () => {
    pushToTrash(item("a", 1));
    pushToTrash(item("b", 2));
    const trash = loadTrash();
    expect(ids(trash)).toEqual(["b", "a"]);
    expect(trash[1]!.dataset.records).toEqual([{ n: "a" }]);
  });

  it("holds at most TRASH_LIMIT, dropping the oldest", () => {
    for (let i = 0; i < TRASH_LIMIT + 3; i++) pushToTrash(item(`l${i}`, i));
    const trash = loadTrash();
    expect(trash).toHaveLength(TRASH_LIMIT);
    expect(trash[0]!.entry.doc.id).toBe(`l${TRASH_LIMIT + 2}`);
    expect(trash.at(-1)!.entry.doc.id).toBe("l3");
  });

  it("replaces an older copy of the same label", () => {
    pushToTrash(item("a", 1));
    pushToTrash(item("b", 2));
    pushToTrash(item("a", 3));
    expect(ids(loadTrash())).toEqual(["a", "b"]);
  });

  it("evicts the oldest entries when the newest does not fit beside them", () => {
    installStorage(3000);
    const pad = "x".repeat(700);
    pushToTrash(item("a", 1, pad));
    pushToTrash(item("b", 2, pad));
    pushToTrash(item("c", 3, pad));
    pushToTrash(item("d", 4, pad));
    const trash = loadTrash();
    expect(trash[0]!.entry.doc.id).toBe("d");
    expect(trash.length).toBeLessThan(4);
  });

  it("leaves the trash as it was when the new label cannot fit even alone", () => {
    installStorage(2000);
    pushToTrash(item("a", 1));
    pushToTrash(item("huge", 2, "x".repeat(5000)));
    expect(ids(loadTrash())).toEqual(["a"]);
  });
});

describe("removeFromTrash", () => {
  it("takes one label out and keeps the rest", () => {
    pushToTrash(item("a", 1));
    pushToTrash(item("b", 2));
    expect(ids(removeFromTrash("a"))).toEqual(["b"]);
    expect(ids(loadTrash())).toEqual(["b"]);
    expect(ids(removeFromTrash("missing"))).toEqual(["b"]);
  });
});

describe("parseTrash", () => {
  it("drops corrupt entries rather than losing the whole trash", () => {
    const good = item("a", 1);
    expect(ids(parseTrash([good, null, { entry: { doc: "nope" } }, 7]))).toEqual(["a"]);
    expect(parseTrash("garbage")).toEqual([]);
  });
});

describe("the trash never costs a live label its save", () => {
  it("evicts trash, oldest first, when saving a label hits the quota", () => {
    installStorage(4000);
    const pad = "x".repeat(800);
    pushToTrash(item("old", 1, pad));
    pushToTrash(item("new", 2, pad));

    saveToLibrary(doc("live", "live", "y".repeat(2200)));

    expect(Object.keys(loadLibrary())).toEqual(["live"]);
    expect(ids(loadTrash())).not.toContain("old");
  });

  it("still reports a full store when emptying the trash is not enough", () => {
    installStorage(1000);
    expect(() => saveToLibrary(doc("live", "live", "y".repeat(2000)))).toThrow(StorageFullError);
  });

  it("evicts trash for merge data too", () => {
    installStorage(3500);
    pushToTrash(item("old", 1, "x".repeat(1500)));
    const big = { names: ["n"], records: [{ n: "z".repeat(1800) }] };
    saveDataset("live", big);
    expect(loadDataset("live")).toEqual(big);
    expect(loadTrash()).toEqual([]);
  });
});

describe("restoring from the trash", () => {
  it("puts a deleted label back in its old place, with its data", () => {
    saveToLibrary(doc("a"));
    saveToLibrary(doc("b"));
    saveToLibrary(doc("c"));
    saveDataset("b", { names: ["n"], records: [{ n: "1" }] });
    const snapshot = snapshotLabel("b")!;
    removeFromLibrary("b");
    pushToTrash({ ...snapshot, deletedAt: 5 });

    const [trashed] = loadTrash();
    restoreLabel(snapshotFromTrash(loadLibrary(), trashed!));

    expect(sortedEntries(loadLibrary()).map((e) => e.doc.id)).toEqual(["a", "b", "c"]);
    expect(loadDataset("b").records).toEqual([{ n: "1" }]);
  });

  it("comes back as a copy when a label with its id exists again", () => {
    saveToLibrary(doc("a", "Shipping"));
    const restored = snapshotFromTrash(loadLibrary(), item("a", 1));
    expect(restored.entry.doc.id).not.toBe("a");
    expect(restored.entry.doc.name).toBe("a (restored)");
  });
});

describe("placeAfter", () => {
  it("moves a label to sit directly after another", () => {
    saveToLibrary(doc("a"));
    saveToLibrary(doc("b"));
    saveToLibrary(doc("c"));
    saveToLibrary(doc("a-copy"));
    placeAfter("a-copy", "a");
    expect(sortedEntries(loadLibrary()).map((e) => e.doc.id)).toEqual(["a", "a-copy", "b", "c"]);
  });

  it("leaves the order alone when the anchor is missing", () => {
    saveToLibrary(doc("a"));
    saveToLibrary(doc("b"));
    placeAfter("b", "missing");
    expect(sortedEntries(loadLibrary()).map((e) => e.doc.id)).toEqual(["a", "b"]);
  });
});
