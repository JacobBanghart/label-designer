import { describe, expect, it } from "vite-plus/test";

import { SCHEMA_VERSION, type ShapeElement, type TextElement } from "../core/document.ts";
import { resolveGeometry } from "../core/label.ts";
import { boundingBox } from "./snapping.ts";
import { outOfBoundsIds } from "./bounds.ts";
import { amend, canRedo, canUndo, createHistory, push, redo, undo } from "./history.ts";
import {
  addElement,
  boxElementFromDrag,
  createDocument,
  createTextElement,
  polylineFromPoints,
  removeElement,
  reorderElement,
  setLabelSize,
  setOrientation,
  updateElement,
} from "./operations.ts";

describe("history", () => {
  it("undoes and redoes through a linear sequence", () => {
    let h = createHistory("a");
    h = push(h, "b");
    h = push(h, "c");

    expect(h.present).toBe("c");
    h = undo(h);
    expect(h.present).toBe("b");
    h = undo(h);
    expect(h.present).toBe("a");
    expect(canUndo(h)).toBe(false);

    h = redo(h);
    expect(h.present).toBe("b");
    expect(canRedo(h)).toBe(true);
  });

  it("clears the redo stack once a new change is made", () => {
    let h = push(push(createHistory("a"), "b"), "c");
    h = undo(h);
    expect(canRedo(h)).toBe(true);

    h = push(h, "d");
    expect(canRedo(h)).toBe(false);
    expect(h.present).toBe("d");
  });

  it("amend replaces the present without adding an undo step", () => {
    let h = push(createHistory("a"), "b");
    const depth = h.past.length;

    h = amend(h, "b-dragging");
    expect(h.present).toBe("b-dragging");
    expect(h.past.length).toBe(depth);

    // One undo returns past the whole gesture, not to a mid-drag frame.
    h = undo(h);
    expect(h.present).toBe("a");
  });

  it("ignores a push of the identical state", () => {
    const h = createHistory("a");
    expect(push(h, "a")).toBe(h);
  });
});

describe("operations", () => {
  it("never mutates the input document", () => {
    const doc = createDocument();
    const frozen = JSON.stringify(doc);
    const el = createTextElement(doc);

    addElement(doc, el);
    updateElement(doc, el.id, { x: 5 });
    removeElement(doc, el.id);
    setOrientation(doc, "landscape");

    expect(JSON.stringify(doc)).toBe(frozen);
  });

  it("stamps the current schema version on new documents", () => {
    expect(createDocument().schemaVersion).toBe(SCHEMA_VERSION);
  });

  it("places a new text element inside the label bounds", () => {
    const doc = createDocument("4x6", "portrait");
    const geometry = resolveGeometry("4x6", "portrait");
    const el = createTextElement(doc);

    expect(el.x).toBeGreaterThanOrEqual(0);
    expect(el.y).toBeGreaterThanOrEqual(0);
    expect(el.x + el.widthPx).toBeLessThanOrEqual(geometry.widthPx);
    expect(el.y + el.heightPx).toBeLessThanOrEqual(geometry.heightPx);
  });

  it("reorders elements within bounds and no-ops at the edges", () => {
    const doc = createDocument();
    const a = createTextElement(doc, "a");
    const b = createTextElement(doc, "b");
    const withBoth = addElement(addElement(doc, a), b);

    expect(reorderElement(withBoth, a.id, "forward").elements.map((e) => e.id)).toEqual([
      b.id,
      a.id,
    ]);
    // a is already at the back; moving it further back changes nothing.
    expect(reorderElement(withBoth, a.id, "backward").elements.map((e) => e.id)).toEqual([
      a.id,
      b.id,
    ]);
  });

  describe("setOrientation", () => {
    it("keeps elements inside the rotated bounds", () => {
      const doc = createDocument("4x6", "portrait");
      const el = createTextElement(doc);
      const rotated = setOrientation(addElement(doc, el), "landscape");
      const geometry = resolveGeometry("4x6", "landscape");

      const moved = rotated.elements[0]!;
      expect(moved.x).toBeGreaterThanOrEqual(0);
      expect(moved.y).toBeGreaterThanOrEqual(0);
      expect(moved.x + moved.widthPx).toBeLessThanOrEqual(geometry.widthPx);
      expect(moved.y + moved.heightPx).toBeLessThanOrEqual(geometry.heightPx);
    });

    it("advances rotation by 90 degrees WITHOUT swapping the stored box", () => {
      // Rotation is about the centre, so a quarter turn already transposes the
      // visual footprint. Swapping widthPx/heightPx as well cancels it out.
      const doc = createDocument("4x6", "portrait");
      const el = { ...createTextElement(doc), rotation: 0 };
      const rotated = setOrientation(addElement(doc, el), "landscape");

      const moved = rotated.elements[0]!;
      expect(moved.widthPx).toBe(el.widthPx);
      expect(moved.heightPx).toBe(el.heightPx);
      expect(moved.rotation).toBe(90);
    });

    it("actually transposes the visual footprint", () => {
      const doc = createDocument("4x6", "portrait");
      const el = { ...createTextElement(doc), rotation: 0 };
      const before = boundingBox(el);
      const after = boundingBox(setOrientation(addElement(doc, el), "landscape").elements[0]!);

      expect(Math.round(after.right - after.left)).toBe(Math.round(before.bottom - before.top));
      expect(Math.round(after.bottom - after.top)).toBe(Math.round(before.right - before.left));
    });

    it("is its own inverse: toggling twice returns to the start", () => {
      // The old implementation used the same mapping both ways, so a round trip
      // landed on a 180-degree rotation and repeated toggles walked elements
      // off the label.
      const doc = createDocument("4x6", "portrait");
      const el = createTextElement(doc);
      const start = addElement(doc, el);

      const roundTrip = setOrientation(setOrientation(start, "landscape"), "portrait");

      expect(roundTrip.elements[0]).toEqual(start.elements[0]);
    });

    it("keeps every element on the label across many toggles", () => {
      const doc = createDocument("4x6", "portrait");
      let current = addElement(doc, createTextElement(doc));
      current = addElement(current, { ...createTextElement(current), id: "second", rotation: 45 });

      for (let i = 0; i < 8; i++) {
        current = setOrientation(
          current,
          current.orientation === "portrait" ? "landscape" : "portrait",
        );
        expect(outOfBoundsIds(current)).toEqual([]);
      }
    });

    it("returns to the original layout after four rotations", () => {
      const doc = createDocument("4x6", "portrait");
      const el = createTextElement(doc);
      const start = addElement(doc, el);

      // portrait -> landscape -> portrait is two rotations; do it twice.
      let current = start;
      for (let i = 0; i < 4; i++) {
        current = setOrientation(
          current,
          current.orientation === "portrait" ? "landscape" : "portrait",
        );
      }

      expect(current.orientation).toBe("portrait");
      expect(current.elements[0]).toEqual(start.elements[0]);
    });

    it("is a no-op when the orientation already matches", () => {
      const doc = createDocument("4x6", "portrait");
      expect(setOrientation(doc, "portrait")).toBe(doc);
    });
  });

  describe("setLabelSize", () => {
    it("rescales elements so they stay within the new label", () => {
      const doc = createDocument("4x6", "portrait");
      const el = createTextElement(doc);
      const resized = setLabelSize(addElement(doc, el), "2x1");
      const geometry = resolveGeometry("2x1", "portrait");

      const moved = resized.elements[0]!;
      expect(moved.x + moved.widthPx).toBeLessThanOrEqual(geometry.widthPx);
      expect(moved.y + moved.heightPx).toBeLessThanOrEqual(geometry.heightPx);
    });

    it("scales font size uniformly and never below the legibility floor", () => {
      const doc = createDocument("4x6", "portrait");
      const el = createTextElement(doc);
      const resized = setLabelSize(addElement(doc, el), "2x1");

      const moved = resized.elements[0] as TextElement;
      expect(moved.fontSizePx).toBeGreaterThanOrEqual(8);
      expect(moved.fontSizePx).toBeLessThan(el.fontSizePx);
    });

    it("scales uniformly: a circle stays a circle and a box keeps its aspect", () => {
      const doc = createDocument("4x6", "portrait");
      const circle = { ...boxElementFromDrag(doc, "ellipse", [100, 100, 500, 500])!, id: "c" };
      const resized = setLabelSize(addElement(doc, circle), "2x1");
      const after = resized.elements[0]!;
      expect(after.widthPx).toBe(after.heightPx);
    });

    it("centres the scaled design on the new label", () => {
      // A box covering the whole 4x6 portrait label.
      const doc = createDocument("4x6", "portrait");
      const full = resolveGeometry("4x6", "portrait");
      const box = boxElementFromDrag(doc, "rect", [0, 0, full.widthPx, full.heightPx])!;
      const resized = setLabelSize(addElement(doc, box), "2x1");
      const to = resolveGeometry("2x1", "portrait");
      const after = resized.elements[0]!;

      // Height-limited: fills the height, centred across the width.
      expect(after.y).toBe(0);
      expect(after.heightPx).toBe(to.heightPx);
      expect(Math.abs(after.x - (to.widthPx - (after.x + after.widthPx)))).toBeLessThanOrEqual(1);
      expect(after.widthPx / after.heightPx).toBeCloseTo(full.widthPx / full.heightPx, 1);
    });

    it("scales corner radii and arrowheads, and keeps a fill-only shape unstroked", () => {
      const doc = createDocument("4x6", "portrait");
      const box = {
        ...boxElementFromDrag(doc, "rect", [0, 0, 600, 600])!,
        strokeWidthPx: 0,
        filled: true,
        cornerRadiusPx: 60,
      };
      const after = setLabelSize(addElement(doc, box), "2x1").elements[0] as ShapeElement & {
        cornerRadiusPx: number;
      };
      expect(after.strokeWidthPx).toBe(0);
      expect(after.cornerRadiusPx).toBe(Math.round(60 * (after.widthPx / 600)));
    });

    it("keeps text fitting: the box shrinks with the type", () => {
      const doc = createDocument("4x6", "portrait");
      const el = { ...createTextElement(doc), fontSizePx: 120, widthPx: 600, heightPx: 288 };
      const resized = setLabelSize(addElement(doc, el), "2x1");
      const moved = resized.elements[0] as TextElement;
      const ratio = moved.fontSizePx / el.fontSizePx;
      expect(moved.heightPx / el.heightPx).toBeCloseTo(ratio, 1);
      expect(moved.widthPx / el.widthPx).toBeCloseTo(ratio, 1);
    });
  });
});

describe("drag-to-draw geometry", () => {
  const doc = createDocument("4x6", "portrait");

  it("builds a rect from a drag regardless of drag direction", () => {
    const forward = boxElementFromDrag(doc, "rect", [100, 100, 300, 250]);
    const backward = boxElementFromDrag(doc, "rect", [300, 250, 100, 100]);

    expect(forward).not.toBeNull();
    // Dragging up-left must give the same box as dragging down-right.
    expect(backward).toMatchObject({
      x: forward!.x,
      y: forward!.y,
      widthPx: forward!.widthPx,
      heightPx: forward!.heightPx,
    });
    expect(forward!.widthPx).toBe(200);
    expect(forward!.heightPx).toBe(150);
  });

  it("discards a stray click rather than adding an invisible speck", () => {
    expect(boxElementFromDrag(doc, "rect", [100, 100, 101, 101])).toBeNull();
    expect(polylineFromPoints(doc, "line", [100, 100, 102, 100])).toBeNull();
  });

  it("normalises polyline points into the bounding box", () => {
    const element = polylineFromPoints(doc, "freehand", [100, 200, 200, 400, 300, 200]);

    expect(element).not.toBeNull();
    expect(element!.x).toBe(100);
    expect(element!.y).toBe(200);
    expect(element!.widthPx).toBe(200);
    expect(element!.heightPx).toBe(200);
    // First point at the box's left edge, mid-height point at the bottom.
    expect(element!.points.slice(0, 2)).toEqual([0, 0]);
    expect(element!.points.slice(2, 4)).toEqual([0.5, 1]);
  });

  it("survives a perfectly straight stroke, which yields a zero-height box", () => {
    const element = polylineFromPoints(doc, "line", [100, 200, 400, 200]);

    expect(element).not.toBeNull();
    expect(element!.heightPx).toBe(0);
    // No NaN from dividing by the zero extent.
    expect(element!.points.every((n) => Number.isFinite(n))).toBe(true);
  });

  it("gives arrows a head and plain lines none", () => {
    const arrow = polylineFromPoints(doc, "arrow", [0, 0, 200, 200]);
    const line = polylineFromPoints(doc, "line", [0, 0, 200, 200]);

    expect(arrow!.arrowHeadPx).toBeGreaterThan(0);
    expect(line!.arrowHeadPx).toBe(0);
  });

  it("scales stroke width, not just extents, when the label size changes", () => {
    const withShape = addElement(doc, boxElementFromDrag(doc, "rect", [0, 0, 400, 400])!);
    const resized = setLabelSize(withShape, "2x1");

    const before = withShape.elements[0] as ShapeElement;
    const after = resized.elements[0] as ShapeElement;
    expect(after.strokeWidthPx).toBeLessThan(before.strokeWidthPx);
    expect(after.strokeWidthPx).toBeGreaterThanOrEqual(1);
  });
});
