import { beforeEach, describe, expect, it } from "vite-plus/test";

import { SCHEMA_VERSION, type LabelDocument, type TextElement } from "../core/document.ts";
import { sampleOrderLabel } from "../core/fixtures/index.ts";
import type { Dataset } from "../core/merge.ts";
import { DPI } from "../core/units.ts";
import {
  BACKUP_FORMAT,
  backupFileName,
  backupFromStorage,
  backupImportMessage,
  importBackup,
  isBackupText,
  parseBackup,
  planBackupMerge,
} from "./backup.ts";
import { loadDataset, saveDataset } from "./dataset.ts";
import { loadLibrary, saveToLibrary, sortedEntries } from "./library.ts";
import { loadUserTemplates, saveUserTemplate } from "./userTemplates.ts";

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

function doc(id: string, name = id, text = "hello"): LabelDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    name,
    sizeId: "4x6",
    orientation: "portrait",
    dpi: DPI,
    elements: [{ ...(sampleOrderLabel().elements[0] as TextElement), id: `${id}-t`, text }],
  };
}

const data: Dataset = { names: ["order"], records: [{ order: "1001" }] };

/** Everything in storage, exported and read back as a file would be. */
function roundTrip() {
  const result = parseBackup(JSON.stringify(backupFromStorage(new Date(2026, 11, 9))));
  if (!result.ok) throw new Error(result.reason);
  return result.backup;
}

beforeEach(() => {
  installStorage();
});

describe("export", () => {
  it("carries every label in list order, its data, and the templates", () => {
    saveToLibrary(doc("a", "Shipping"));
    saveToLibrary(doc("b", "Bin"));
    saveDataset("a", data);
    saveUserTemplate(doc("b", "Bin"));

    const backup = backupFromStorage(new Date(Date.UTC(2026, 11, 9)));
    expect(backup.format).toBe(BACKUP_FORMAT);
    expect(backup.exportedAt).toBe("2026-12-09T00:00:00.000Z");
    expect(backup.labels.map((l) => l.doc.name)).toEqual(["Shipping", "Bin"]);
    expect(backup.labels[0]!.dataset).toEqual(data);
    expect(backup.labels[1]).not.toHaveProperty("dataset");
    expect(backup.templates.map((t) => t.doc.name)).toEqual(["Bin"]);
  });

  it("names the file by local date", () => {
    expect(backupFileName(new Date(2026, 0, 5))).toBe("no-bs-labels-backup-2026-01-05.json");
  });
});

describe("isBackupText", () => {
  it("tells a backup from a label design", () => {
    expect(isBackupText(JSON.stringify(backupFromStorage()))).toBe(true);
    expect(isBackupText(JSON.stringify(doc("a")))).toBe(false);
    expect(isBackupText("not json")).toBe(false);
  });
});

describe("parseBackup", () => {
  it("refuses a file that is not JSON", () => {
    const result = parseBackup("not json");
    expect(result.ok).toBe(false);
  });

  it("points a single label design at Import label", () => {
    const result = parseBackup(JSON.stringify(doc("a")));
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) expect(result.reason).toContain("Import label");
  });

  it("refuses a backup from a newer version", () => {
    const result = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 99, labels: [] }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("newer version");
  });

  it("keeps the readable labels and counts the damaged ones", () => {
    const result = parseBackup(
      JSON.stringify({
        format: BACKUP_FORMAT,
        version: 1,
        labels: [{ doc: doc("a") }, { doc: { id: 5 } }, "junk"],
        templates: [{ nope: true }],
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.backup.labels.map((l) => l.doc.id)).toEqual(["a"]);
    expect(result.skipped).toBe(3);
  });
});

describe("import", () => {
  it("restores everything into an empty browser (the move to a new address)", () => {
    saveToLibrary(doc("a", "Shipping"));
    saveToLibrary(doc("b", "Bin"));
    saveDataset("a", data);
    saveUserTemplate(doc("b", "Bin"));
    const backup = roundTrip();

    installStorage(); // the new site's storage starts empty
    const plan = importBackup(backup);

    expect(plan).toMatchObject({ added: 2, copied: 0, unchanged: 0, templatesAdded: 1 });
    expect(sortedEntries(loadLibrary()).map((e) => e.doc.name)).toEqual(["Shipping", "Bin"]);
    expect(loadDataset("a")).toEqual(data);
    expect(loadUserTemplates().map((t) => t.doc.name)).toEqual(["Bin"]);
  });

  it("importing the same backup twice changes nothing", () => {
    saveToLibrary(doc("a"));
    saveDataset("a", data);
    saveUserTemplate(doc("a"));
    const backup = roundTrip();
    const before = JSON.stringify([loadLibrary(), loadUserTemplates()]);

    const plan = importBackup(backup);

    expect(plan).toMatchObject({ added: 0, copied: 0, unchanged: 1, templatesAdded: 0 });
    expect(JSON.stringify([loadLibrary(), loadUserTemplates()])).toBe(before);
    expect(backupImportMessage(plan)).toContain("Nothing changed");
  });

  it("never overwrites a label that changed since the backup: it comes in beside it", () => {
    saveToLibrary(doc("a", "Shipping", "old"));
    const backup = roundTrip();
    saveToLibrary(doc("a", "Shipping", "edited since"));

    const plan = importBackup(backup);

    expect(plan.copied).toBe(1);
    const entries = sortedEntries(loadLibrary());
    expect(entries.map((e) => e.doc.name)).toEqual(["Shipping", "Shipping (imported)"]);
    expect(loadLibrary().a!.doc).toEqual(doc("a", "Shipping", "edited since"));
    expect(entries[1]!.doc.id).not.toBe("a");
    expect(backupImportMessage(plan)).toContain("nothing was overwritten");
  });

  it("a label whose data differs comes in as a copy, keeping both sets of data", () => {
    saveToLibrary(doc("a"));
    saveDataset("a", data);
    const backup = roundTrip();
    const mine: Dataset = { names: ["order"], records: [{ order: "2002" }] };
    saveDataset("a", mine);

    importBackup(backup);

    const copy = sortedEntries(loadLibrary())[1]!;
    expect(loadDataset("a")).toEqual(mine);
    expect(loadDataset(copy.doc.id)).toEqual(data);
  });

  it("appends imported labels after the ones already here", () => {
    saveToLibrary(doc("x", "Mine"));
    const plan = planBackupMerge(loadLibrary(), loadDataset, [], {
      format: BACKUP_FORMAT,
      version: 1,
      exportedAt: "",
      labels: [
        { doc: doc("a", "One"), updatedAt: 1 },
        { doc: doc("b", "Two"), updatedAt: 2 },
      ],
      templates: [],
    });
    expect(sortedEntries(plan.library).map((e) => e.doc.name)).toEqual(["Mine", "One", "Two"]);
  });

  it("a template whose id is taken by a different one comes in as a copy", () => {
    saveUserTemplate(doc("a", "Return"));
    const backup = roundTrip();
    installStorage();
    const [template] = backup.templates;
    localStorage.setItem(
      "label-designer:templates",
      JSON.stringify([{ ...template, doc: { ...template!.doc, name: "Return v2" } }]),
    );

    const plan = importBackup(backup);

    expect(plan.templatesAdded).toBe(1);
    expect(loadUserTemplates().map((t) => t.doc.name)).toEqual(["Return v2", "Return (imported)"]);
  });

  it("fails whole when the labels do not fit, leaving storage as it was", () => {
    saveToLibrary(doc("a"));
    const backup = roundTrip();
    installStorage();
    const before = JSON.stringify(loadLibrary());
    const setItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (key, value) => {
      if (key === "label-designer:library") throw new Error("QuotaExceededError");
      setItem(key, value);
    };

    expect(() => importBackup(backup)).toThrow(/storage is full/i);
    localStorage.setItem = setItem;
    expect(JSON.stringify(loadLibrary())).toBe(before);
  });
});

describe("backupImportMessage", () => {
  it("counts labels and templates", () => {
    expect(backupImportMessage({ added: 2, copied: 1, unchanged: 1, templatesAdded: 1 }, 1)).toBe(
      "Imported 3 labels and 1 template. One came in as an “(imported)” copy beside a different label you already had; nothing was overwritten. 1 label was already here. 1 item in the file could not be read and was left out.",
    );
  });
});
