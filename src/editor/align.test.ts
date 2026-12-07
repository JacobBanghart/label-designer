import { describe, expect, it } from "vite-plus/test";

import type { LabelDocument, TextElement } from "../core/document.ts";
import { resolveGeometry } from "../core/label.ts";
import { alignElements, alignToLabel, distributeElements, labelSafeArea } from "./align.ts";
import { createDocument } from "./operations.ts";
import { boundingBox } from "./snapping.ts";

const geometry = resolveGeometry("4x6", "portrait"); // 812 x 1218

function text(id: string, x: number, y: number, w = 100, h = 50): TextElement {
  return {
    id,
    kind: "text",
    x,
    y,
    widthPx: w,
    heightPx: h,
    rotation: 0,
    text: id,
    fontSizePx: 20,
    fontFamily: "sans-serif",
    bold: false,
    italic: false,
    align: "left",
    verticalAlign: "top",
  };
}

function docWith(...elements: TextElement[]): LabelDocument {
  return { ...createDocument("4x6", "portrait"), elements };
}

const ids = (doc: LabelDocument) => doc.elements.map((e) => e.id);
const boxOf = (doc: LabelDocument, id: string) =>
  boundingBox(doc.elements.find((e) => e.id === id)!);

describe("alignElements", () => {
  it("aligns several elements to their leftmost edge", () => {
    const doc = docWith(text("a", 100, 0), text("b", 250, 100), text("c", 400, 200));

    const result = alignElements(doc, ["a", "b", "c"], "left");

    expect(boxOf(result, "a").left).toBe(100);
    expect(boxOf(result, "b").left).toBe(100);
    expect(boxOf(result, "c").left).toBe(100);
  });

  it("aligns to the rightmost edge", () => {
    const doc = docWith(text("a", 100, 0), text("b", 250, 100));

    const result = alignElements(doc, ["a", "b"], "right");

    expect(boxOf(result, "a").right).toBe(350);
    expect(boxOf(result, "b").right).toBe(350);
  });

  it("does not move elements outside the selection", () => {
    const doc = docWith(text("a", 100, 0), text("b", 250, 100), text("other", 700, 900));

    const result = alignElements(doc, ["a", "b"], "left");

    expect(boxOf(result, "other").left).toBe(700);
  });

  it("centres a single element on the LABEL, since it has nothing else to align to", () => {
    const doc = docWith(text("a", 0, 0, 200, 100));

    const result = alignElements(doc, ["a"], "centreX");

    expect(boxOf(result, "a").centreX).toBeCloseTo(geometry.widthPx / 2, 0);
  });

  it("aligns a single element to the label edge", () => {
    const doc = docWith(text("a", 300, 300));

    expect(boxOf(alignElements(doc, ["a"], "left"), "a").left).toBe(0);
    expect(boxOf(alignElements(doc, ["a"], "bottom"), "a").bottom).toBe(geometry.heightPx);
  });

  it("uses the rotated footprint, not the stored box", () => {
    // 200x50 rotated 90 degrees is visually 50 wide and 200 tall.
    const rotated = { ...text("a", 300, 300, 200, 50), rotation: 90 };
    const doc = docWith(rotated);

    const result = alignElements(doc, ["a"], "left");

    expect(boxOf(result, "a").left).toBeCloseTo(0, 6);
  });

  it("is a no-op for an empty selection", () => {
    const doc = docWith(text("a", 100, 0));

    expect(alignElements(doc, [], "left")).toBe(doc);
  });

  it("preserves element order", () => {
    const doc = docWith(text("a", 100, 0), text("b", 250, 100), text("c", 400, 200));

    expect(ids(alignElements(doc, ["a", "c"], "top"))).toEqual(["a", "b", "c"]);
  });
});

describe("distributeElements", () => {
  it("spaces three elements evenly by centre, leaving the extremes alone", () => {
    const doc = docWith(text("a", 0, 0), text("b", 40, 0), text("c", 400, 0));

    const result = distributeElements(doc, ["a", "b", "c"], "horizontal");

    expect(boxOf(result, "a").centreX).toBe(50);
    expect(boxOf(result, "c").centreX).toBe(450);
    // Midpoint of 50 and 450.
    expect(boxOf(result, "b").centreX).toBe(250);
  });

  it("distributes vertically too", () => {
    const doc = docWith(text("a", 0, 0), text("b", 0, 10), text("c", 0, 400));

    const result = distributeElements(doc, ["a", "b", "c"], "vertical");

    expect(boxOf(result, "b").centreY).toBe(225);
  });

  it("needs at least three elements", () => {
    const doc = docWith(text("a", 0, 0), text("b", 100, 0));

    expect(distributeElements(doc, ["a", "b"], "horizontal")).toBe(doc);
  });

  it("works regardless of the order ids are given in", () => {
    const doc = docWith(text("a", 0, 0), text("b", 40, 0), text("c", 400, 0));

    const forward = distributeElements(doc, ["a", "b", "c"], "horizontal");
    const shuffled = distributeElements(doc, ["c", "a", "b"], "horizontal");

    expect(boxOf(shuffled, "b").centreX).toBe(boxOf(forward, "b").centreX);
  });

  it("does not mutate the input document", () => {
    const doc = docWith(text("a", 0, 0), text("b", 40, 0), text("c", 400, 0));
    const before = JSON.stringify(doc);

    distributeElements(doc, ["a", "b", "c"], "horizontal");

    expect(JSON.stringify(doc)).toBe(before);
  });
});

describe("labelSafeArea", () => {
  it("insets a square-cornered label by 1/16 in at its DPI", () => {
    const doc = docWith();
    expect(labelSafeArea(doc)).toEqual({ left: 13, top: 13, right: 799, bottom: 1205 });
    const at300 = { ...doc, dpi: 300 };
    const g300 = resolveGeometry("4x6", "portrait", 300);
    expect(labelSafeArea(at300)).toEqual({
      left: 19,
      top: 19,
      right: g300.widthPx - 19,
      bottom: g300.heightPx - 19,
    });
  });

  it("keeps edge snaps inside the circle on round stock", () => {
    const round = { ...createDocument("4x6", "portrait"), sizeId: "custom" as const };
    const doc: LabelDocument = {
      ...round,
      customSize: { widthIn: 2, heightIn: 2, shape: "round" },
      elements: [],
    };
    const safe = labelSafeArea(doc);
    const r = 203; // 2 in at 203 DPI = 406 px across
    // A box filling the safe area keeps its corners inside the circle.
    const corner = Math.hypot(safe.left - r, safe.top - r);
    expect(corner).toBeLessThanOrEqual(r);
    expect(safe.left).toBeGreaterThan(13);
  });
});

describe("alignToLabel", () => {
  it("centres a single element on the label", () => {
    const doc = docWith(text("a", 10, 20, 100, 50));
    const result = alignToLabel(doc, ["a"], "centreX");
    expect(boxOf(result, "a").centreX).toBe(geometry.widthPx / 2);
    expect(boxOf(result, "a").top).toBe(20);
    const both = alignToLabel(result, ["a"], "centreY");
    expect(boxOf(both, "a").centreY).toBe(geometry.heightPx / 2);
  });

  it("snaps to the safe area's edges, not the die-cut", () => {
    const doc = docWith(text("a", 300, 300, 100, 50));
    const safe = labelSafeArea(doc);
    expect(boxOf(alignToLabel(doc, ["a"], "left"), "a").left).toBe(safe.left);
    expect(boxOf(alignToLabel(doc, ["a"], "right"), "a").right).toBe(safe.right);
    expect(boxOf(alignToLabel(doc, ["a"], "top"), "a").top).toBe(safe.top);
    expect(boxOf(alignToLabel(doc, ["a"], "bottom"), "a").bottom).toBe(safe.bottom);
  });

  it("moves a multi-selection as a group, keeping its arrangement", () => {
    const doc = docWith(text("a", 100, 100), text("b", 300, 200), text("other", 0, 0));
    const result = alignToLabel(doc, ["a", "b"], "centreX");
    const a = boxOf(result, "a");
    const b = boxOf(result, "b");
    expect(b.left - a.left).toBe(200);
    expect((a.left + b.right) / 2).toBe(geometry.widthPx / 2);
    expect(boxOf(result, "other").left).toBe(0);
  });

  it("uses the visible box of a rotated element", () => {
    const doc = docWith({ ...text("a", 300, 300, 200, 40), rotation: 90 });
    const result = alignToLabel(doc, ["a"], "left");
    expect(boxOf(result, "a").left).toBeCloseTo(labelSafeArea(doc).left, 6);
  });

  it("returns the same document when nothing would move, so no empty undo step", () => {
    const doc = docWith(text("a", 13, 13));
    expect(alignToLabel(doc, ["a"], "left")).toBe(doc);
    expect(alignToLabel(doc, [], "left")).toBe(doc);
  });
});
