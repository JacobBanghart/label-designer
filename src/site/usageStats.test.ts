import { describe, expect, it } from "vite-plus/test";

import { cameFrom, countAction, countPageView, editAction, hasSavedLabels } from "./usageStats.ts";

const storage = (items: Record<string, string>) => ({
  getItem: (key: string) => items[key] ?? null,
});

describe("usage stats", () => {
  it("say only whether the visit came from this site", () => {
    const site = "https://labels.example";
    expect(cameFrom("https://labels.example/de/?x=1", site)).toBe("this_site");
    expect(cameFrom("https://www.google.com/search?q=labels", site)).toBe("elsewhere");
    expect(cameFrom("", site)).toBe("elsewhere");
  });

  it("know a returning browser by its saved labels", () => {
    expect(hasSavedLabels(storage({}))).toBe(false);
    expect(hasSavedLabels(storage({ "label-designer:library": "{}" }))).toBe(false);
    expect(hasSavedLabels(storage({ "label-designer:library": '{"a":1}' }))).toBe(true);
    expect(hasSavedLabels(storage({ "label-designer:current": "{}" }))).toBe(true);
  });

  it("count what is added to a label, never what it says", () => {
    const text = { kind: "text", text: "Ada Lovelace" };
    const barcode = { kind: "barcode", value: "0123456789012" };
    expect(editAction({ type: "addElement", element: text } as never)).toEqual({
      name: "element_added",
      kind: "text",
    });
    expect(editAction({ type: "addElement", element: barcode } as never)).toEqual({
      name: "element_added",
      kind: "barcode",
    });
    expect(editAction({ type: "undo" })).toBeNull();
  });

  it("never throw", () => {
    expect(() => countPageView("editor", "en")).not.toThrow();
    expect(() => countAction("export", "pdf")).not.toThrow();
  });
});
