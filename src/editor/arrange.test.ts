import { describe, expect, it } from "vite-plus/test";

import type { LabelDocument } from "../core/document.ts";
import { moveElementTo, reorderElements } from "./arrange.ts";
import { createDocument, createShapeElement } from "./operations.ts";

const base = createDocument();
const [a, b, c, d] = [0, 1, 2, 3].map(() => createShapeElement(base, "rect"));
const doc: LabelDocument = { ...base, elements: [a!, b!, c!, d!] };
const order = (next: LabelDocument) =>
  next.elements.map((el) => ["a", "b", "c", "d"][doc.elements.indexOf(el)]).join("");

describe("reorderElements", () => {
  it("moves one element a step either way", () => {
    expect(order(reorderElements(doc, [b!.id], "forward"))).toBe("acbd");
    expect(order(reorderElements(doc, [b!.id], "backward"))).toBe("bacd");
  });

  it("moves a contiguous selection as a block", () => {
    expect(order(reorderElements(doc, [a!.id, b!.id], "forward"))).toBe("cabd");
    expect(order(reorderElements(doc, [c!.id, d!.id], "backward"))).toBe("acdb");
  });

  it("moves separate selected elements independently", () => {
    expect(order(reorderElements(doc, [a!.id, c!.id], "forward"))).toBe("badc");
  });

  it("returns the same document when nothing can move", () => {
    expect(reorderElements(doc, [d!.id], "forward")).toBe(doc);
    expect(reorderElements(doc, [a!.id], "backward")).toBe(doc);
    expect(reorderElements(doc, [c!.id, d!.id], "forward")).toBe(doc);
  });
});

describe("moveElementTo", () => {
  it("moves an element straight to a paint index", () => {
    expect(order(moveElementTo(doc, a!.id, 3))).toBe("bcda");
    expect(order(moveElementTo(doc, d!.id, 0))).toBe("dabc");
    expect(order(moveElementTo(doc, b!.id, 2))).toBe("acbd");
  });

  it("clamps to the ends and leaves the document alone when nothing moves", () => {
    expect(order(moveElementTo(doc, a!.id, 99))).toBe("bcda");
    expect(order(moveElementTo(doc, c!.id, -5))).toBe("cabd");
    expect(moveElementTo(doc, b!.id, 1)).toBe(doc);
    expect(moveElementTo(doc, "missing", 0)).toBe(doc);
  });
});
