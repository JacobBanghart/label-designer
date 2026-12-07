import { describe, expect, it } from "vite-plus/test";

import type { Element } from "../core/document.ts";
import { selectionSummary } from "./MultiInspector.tsx";

const of = (...kinds: Element["kind"][]) => kinds.map((kind) => ({ kind }) as Element);

describe("selectionSummary", () => {
  it("counts each kind, singular and plural, in order of first appearance", () => {
    expect(selectionSummary(of("text", "text", "text"))).toBe("3 text");
    expect(selectionSummary(of("rect", "text", "rect", "barcode"))).toBe(
      "2 rectangles, 1 text, 1 barcode",
    );
    expect(selectionSummary(of("freehand"))).toBe("1 drawing");
  });
});
