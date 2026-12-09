import { describe, expect, it } from "vite-plus/test";

import { hatchSegments, latticeHatch, unprintableBands } from "./hatch.ts";

describe("hatchSegments", () => {
  it("keeps every line inside the box", () => {
    for (const [width, height] of [
      [680, 230],
      [40, 300],
      [300, 40],
      [12, 12],
    ] as const) {
      const segments = hatchSegments(width, height, 20);
      expect(segments.length).toBeGreaterThan(0);
      for (const [x1, y1, x2, y2] of segments) {
        for (const x of [x1, x2]) expect(x).toBeGreaterThanOrEqual(0);
        for (const x of [x1, x2]) expect(x).toBeLessThanOrEqual(width);
        for (const y of [y1, y2]) expect(y).toBeGreaterThanOrEqual(0);
        for (const y of [y1, y2]) expect(y).toBeLessThanOrEqual(height);
      }
    }
  });

  it("spans the whole box, so the bounds the Transformer measures are the element's", () => {
    const segments = hatchSegments(680, 230, 38);
    const xs = segments.flatMap(([x1, , x2]) => [x1, x2]);
    const ys = segments.flatMap(([, y1, , y2]) => [y1, y2]);
    expect(Math.min(...xs)).toBe(0);
    expect(Math.max(...xs)).toBeLessThanOrEqual(680);
    expect(Math.max(...xs)).toBeGreaterThan(680 - 38);
    expect(Math.min(...ys)).toBe(0);
    expect(Math.max(...ys)).toBe(230);
  });

  it("stays at 45 degrees after clipping", () => {
    for (const [x1, y1, x2, y2] of hatchSegments(100, 60, 10)) {
      expect(x2 - x1).toBeCloseTo(y1 - y2);
    }
  });

  it("draws nothing for an empty box", () => {
    expect(hatchSegments(0, 50, 10)).toEqual([]);
    expect(hatchSegments(50, 0, 10)).toEqual([]);
  });
});

describe("unprintable band hatch", () => {
  it("tiles the bands without overlap: sides full height, ends between them", () => {
    expect(unprintableBands(732, 1181, 18, 35)).toEqual([
      { x: 0, y: 0, width: 18, height: 1181 },
      { x: 714, y: 0, width: 18, height: 1181 },
      { x: 18, y: 0, width: 696, height: 35 },
      { x: 18, y: 1146, width: 696, height: 35 },
    ]);
    expect(unprintableBands(576, 800, 32, 0)).toHaveLength(2);
    expect(unprintableBands(576, 800, 0, 0)).toEqual([]);
  });

  it("keeps every line inside its box, on one lattice across boxes", () => {
    const boxes = unprintableBands(732, 1181, 18, 35);
    for (const box of boxes) {
      const segments = latticeHatch(box, 10);
      expect(segments.length).toBeGreaterThan(0);
      for (const [x1, y1, x2, y2] of segments) {
        for (const x of [x1, x2]) {
          expect(x).toBeGreaterThanOrEqual(box.x);
          expect(x).toBeLessThanOrEqual(box.x + box.width);
        }
        for (const y of [y1, y2]) {
          expect(y).toBeGreaterThanOrEqual(box.y);
          expect(y).toBeLessThanOrEqual(box.y + box.height);
        }
        // Each line is x + y = a multiple of the spacing, whichever box it is in.
        expect((x1 + y1) % 10).toBe(0);
        expect(x1 + y1).toBe(x2 + y2);
      }
    }
  });
});
