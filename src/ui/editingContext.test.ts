import { describe, expect, it } from "vite-plus/test";

import { editingContext } from "./editingContext.ts";
import type { LabelDocument } from "../core/document.ts";

const doc = {
  elements: [
    { id: "t", kind: "text", text: "$9.99" },
    { id: "r", kind: "rect" },
  ],
} as unknown as Pick<LabelDocument, "elements">;

describe("the editing bar's wording", () => {
  it("names the selected element, as the Layers list does", () => {
    expect(editingContext(doc, ["t"], "design")).toBe("Text: $9.99");
    expect(editingContext(doc, ["r"], "design")).toBe("Rectangle");
  });

  it("counts a multiple selection", () => {
    expect(editingContext(doc, ["t", "r"], "design")).toBe("2 elements");
  });

  it("names the tab when the field is not an element's", () => {
    expect(editingContext(doc, ["t"], "data")).toBe("Data");
    expect(editingContext(doc, [], "printer")).toBe("Printer settings");
    expect(editingContext(doc, [], "design")).toBe("Label");
  });
});
