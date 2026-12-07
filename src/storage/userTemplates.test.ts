import { beforeEach, describe, expect, it } from "vite-plus/test";

import { SCHEMA_VERSION, type LabelDocument, type TextElement } from "../core/document.ts";
import { DPI } from "../core/units.ts";
import { createDocument } from "../editor/operations.ts";
import { applyTemplate } from "../editor/templates.ts";
import { StorageFullError } from "./library.ts";
import { loadTrash, pushToTrash } from "./trash.ts";
import {
  asLabelTemplate,
  deleteUserTemplate,
  loadUserTemplates,
  parseUserTemplates,
  restoreUserTemplate,
  saveUserTemplate,
} from "./userTemplates.ts";

/** In-memory localStorage with a character quota, like the real ~5MB one. */
function installStorage(quota = Infinity) {
  const store = new Map<string, string>();
  const used = () => [...store].reduce((n, [k, v]) => n + k.length + v.length, 0);
  globalThis.localStorage = {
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
  return store;
}

function textEl(id: string, extra: Partial<TextElement> = {}): TextElement {
  return {
    id,
    kind: "text",
    x: 10,
    y: 10,
    widthPx: 200,
    heightPx: 40,
    rotation: 0,
    text: "Hi",
    fontSizePx: 30,
    fontFamily: "Inter",
    bold: false,
    italic: false,
    align: "left",
    verticalAlign: "top",
    ...extra,
  };
}

function label(id: string, name: string, extra: Partial<LabelDocument> = {}): LabelDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    name,
    sizeId: "2x1",
    orientation: "landscape",
    dpi: DPI,
    elements: [textEl("t1"), textEl("t2", { binding: "sku" })],
    ...extra,
  };
}

beforeEach(() => {
  installStorage();
});

describe("saving templates", () => {
  it("stores the label with its name and the variables it binds", () => {
    const { saved, replaced } = saveUserTemplate(label("a", "Jar label"), 5);
    expect(replaced).toBe(false);
    expect(saved).toMatchObject({ sourceId: "a", savedAt: 5, variables: ["sku"] });
    expect(loadUserTemplates()).toEqual([saved]);
  });

  it("replaces the template saved from the same label, in place, rather than adding another", () => {
    saveUserTemplate(label("a", "First"));
    const b = saveUserTemplate(label("b", "Second")).saved;
    const again = saveUserTemplate(label("a", "First, revised"));
    expect(again.replaced).toBe(true);
    expect(loadUserTemplates().map((t) => t.doc.name)).toEqual(["First, revised", "Second"]);
    expect(loadUserTemplates()[1]).toEqual(b);
  });

  it("names a nameless label's template", () => {
    expect(saveUserTemplate(label("a", "  ")).saved.doc.name).toBe("Untitled template");
  });

  it("gives up the recently-deleted labels before failing, then fails loudly", () => {
    installStorage(5000);
    pushToTrash({
      entry: { doc: label("old", "old" + "x".repeat(2500)), updatedAt: 0, order: 0 },
      dataset: { names: [], records: [] },
      deletedAt: 1,
    });
    saveUserTemplate(label("a", "big" + "y".repeat(1500)));
    expect(loadTrash()).toEqual([]);
    expect(loadUserTemplates()).toHaveLength(1);

    expect(() => saveUserTemplate(label("b", "z".repeat(6000)))).toThrow(StorageFullError);
    expect(loadUserTemplates()).toHaveLength(1);
  });
});

describe("deleting templates", () => {
  it("removes one and can put it back in its old place", () => {
    for (const id of ["a", "b", "c"]) saveUserTemplate(label(id, id));
    const middle = loadUserTemplates()[1]!;
    const { templates, removed } = deleteUserTemplate(middle.id);
    expect(templates.map((t) => t.doc.name)).toEqual(["a", "c"]);
    expect(removed).toEqual({ template: middle, index: 1 });
    restoreUserTemplate(removed!.template, removed!.index);
    expect(loadUserTemplates().map((t) => t.doc.name)).toEqual(["a", "b", "c"]);
  });

  it("ignores an unknown id", () => {
    saveUserTemplate(label("a", "a"));
    expect(deleteUserTemplate("nope").removed).toBeNull();
    expect(loadUserTemplates()).toHaveLength(1);
  });
});

describe("parseUserTemplates", () => {
  it("drops damaged entries instead of losing every template", () => {
    const good = saveUserTemplate(label("a", "a")).saved;
    expect(parseUserTemplates([good, null, { id: "x" }, { id: 3, doc: good.doc }, "junk"])).toEqual(
      [good],
    );
    expect(parseUserTemplates({ not: "a list" })).toEqual([]);
  });
});

describe("applying a user template", () => {
  it("sets the size and orientation like a built-in, keeps the label's id, and mints fresh element ids", () => {
    const { saved } = saveUserTemplate(label("a", "Jar label"));
    const template = asLabelTemplate(saved, "2 x 1");
    const current = { ...createDocument("4x6", "portrait"), name: "Untitled label 3" };
    const applied = applyTemplate(current, template);
    expect(applied).toMatchObject({
      id: current.id,
      name: "Jar label",
      sizeId: "2x1",
      orientation: "landscape",
    });
    expect(applied.elements.map((el) => el.id)).not.toContain("t1");
    const again = applyTemplate(current, template);
    expect(again.elements[0]!.id).not.toBe(applied.elements[0]!.id);
    expect(template.variables).toEqual(["sku"]);
  });

  it("converts to the label's DPI, as the built-ins do", () => {
    const { saved } = saveUserTemplate(label("a", "Jar label"));
    const current = { ...createDocument("4x6", "portrait"), dpi: 300 };
    const applied = applyTemplate(current, asLabelTemplate(saved, ""));
    expect(applied.dpi).toBe(300);
    expect((applied.elements[0] as TextElement).fontSizePx).toBe(Math.round((30 * 300) / 203));
  });

  it("keeps a custom stock size", () => {
    const custom = label("a", "Custom", {
      sizeId: "custom",
      customSize: { shape: "rect", widthIn: 1.5, heightIn: 0.75 },
    });
    const { saved } = saveUserTemplate(custom);
    const applied = applyTemplate(createDocument("4x6", "portrait"), asLabelTemplate(saved, ""));
    expect(applied.customSize).toEqual({ shape: "rect", widthIn: 1.5, heightIn: 0.75 });
  });
});
