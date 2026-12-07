import { describe, expect, it } from "vite-plus/test";

import { lockEdgeResize, proportionalSize, type Box } from "./aspectLock.ts";

/** The box's centre, in absolute coordinates. */
function centre(box: Box) {
  const cos = Math.cos(box.rotation);
  const sin = Math.sin(box.rotation);
  return {
    x: box.x + (box.width / 2) * cos - (box.height / 2) * sin,
    y: box.y + (box.width / 2) * sin + (box.height / 2) * cos,
  };
}

describe("lockEdgeResize", () => {
  const old: Box = { x: 100, y: 50, width: 200, height: 100, rotation: 0 };

  it("makes a side handle scale the height with the width", () => {
    // Dragging middle-right out by 100: Konva only widens the box.
    const stretched = { ...old, width: 300 };
    const locked = lockEdgeResize(old, stretched, "middle-right");
    expect(locked.width).toBe(300);
    expect(locked.height).toBeCloseTo(150);
    // The new height is shared above and below the original centre line.
    expect(locked.y).toBeCloseTo(25);
    expect(locked.x).toBeCloseTo(100);
  });

  it("makes a top or bottom handle scale the width with the height", () => {
    const stretched = { ...old, height: 50 };
    const locked = lockEdgeResize(old, stretched, "bottom-center");
    expect(locked.height).toBe(50);
    expect(locked.width).toBeCloseTo(100);
    expect(locked.x).toBeCloseTo(150);
  });

  it("keeps the perpendicular centre line in place on a rotated box", () => {
    const rotated: Box = { ...old, rotation: Math.PI / 6 };
    const stretched = { ...rotated, width: 260 };
    const locked = lockEdgeResize(rotated, stretched, "middle-right");
    expect(locked.height / locked.width).toBeCloseTo(0.5);
    // Projected onto the box's own y axis, the centre has not moved.
    const axis = { x: -Math.sin(rotated.rotation), y: Math.cos(rotated.rotation) };
    const before = centre(stretched);
    const after = centre(locked);
    expect((after.x - before.x) * axis.x + (after.y - before.y) * axis.y).toBeCloseTo(0);
  });

  it("leaves corner handles to Konva's own keepRatio", () => {
    const next = { ...old, width: 260, height: 90 };
    expect(lockEdgeResize(old, next, "bottom-right")).toBe(next);
    expect(lockEdgeResize(old, next, null)).toBe(next);
  });
});

describe("proportionalSize", () => {
  it("derives the height from a typed width, and the reverse", () => {
    expect(proportionalSize({ widthPx: 400, heightPx: 100 }, { widthPx: 200 })).toEqual({
      widthPx: 200,
      heightPx: 50,
    });
    expect(proportionalSize({ widthPx: 400, heightPx: 100 }, { heightPx: 300 })).toEqual({
      widthPx: 1200,
      heightPx: 300,
    });
  });

  it("never collapses either side below a dot", () => {
    expect(proportionalSize({ widthPx: 1000, heightPx: 10 }, { widthPx: 20 })).toEqual({
      widthPx: 20,
      heightPx: 1,
    });
    expect(proportionalSize({ widthPx: 100, heightPx: 100 }, { widthPx: 0 })).toEqual({
      widthPx: 1,
      heightPx: 1,
    });
  });
});
