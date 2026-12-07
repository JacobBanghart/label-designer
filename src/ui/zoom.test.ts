import { describe, expect, it } from "vite-plus/test";

import { MAX_FIT_SCALE, MIN_FIT_SCALE, fitScale, zoomIn, zoomLabel, zoomOut } from "./zoom.ts";

describe("fitScale", () => {
  // The reported case: a 2x1 label in a 1160 px panel sat at 100%, 406 px wide.
  it("enlarges a small label to fill the panel", () => {
    const scale = fitScale({ width: 1160, height: 800 }, { width: 406, height: 203 }, 48, 0.4);
    expect(scale).toBeCloseTo((1160 - 48) / 406, 5);
    expect(scale).toBeGreaterThan(2.5);
  });

  it("stops enlarging at the maximum", () => {
    expect(fitScale({ width: 4000, height: 4000 }, { width: 219, height: 219 }, 48, 0.4)).toBe(
      MAX_FIT_SCALE,
    );
  });

  it("shrinks a large label to fit, limited by the tighter side", () => {
    const scale = fitScale({ width: 1160, height: 800 }, { width: 812, height: 1218 }, 48, 0.4);
    expect(scale).toBeCloseTo((800 - 48) / 1218, 5);
  });

  it("never collapses or flips in a panel smaller than the margin", () => {
    expect(fitScale({ width: 20, height: 20 }, { width: 812, height: 1218 }, 48, 0.4)).toBe(
      MIN_FIT_SCALE,
    );
  });

  it("takes a separate margin per axis", () => {
    const margin = { x: 48, y: 96 };
    expect(
      fitScale({ width: 1160, height: 800 }, { width: 812, height: 1218 }, margin, 0.4),
    ).toBeCloseTo((800 - 96) / 1218, 5);
    expect(
      fitScale({ width: 600, height: 4000 }, { width: 812, height: 1218 }, margin, 0.4),
    ).toBeCloseTo((600 - 48) / 812, 5);
  });

  it("uses the fallback before the panel is measured", () => {
    expect(fitScale({ width: 0, height: 0 }, { width: 812, height: 1218 }, 48, 0.4)).toBe(0.4);
  });
});

describe("zoom steps", () => {
  it("steps to the next round level from anywhere, including a fit scale", () => {
    expect(zoomIn(1)).toBe(1.25);
    expect(zoomIn(2.74)).toBe(3);
    expect(zoomOut(2.74)).toBe(2);
    expect(zoomOut(1)).toBe(0.75);
  });

  it("stays within the ladder at both ends", () => {
    expect(zoomIn(8)).toBe(8);
    expect(zoomOut(0.1)).toBe(0.1);
    expect(zoomOut(0.05)).toBe(0.1);
  });

  it("reads as a whole percentage", () => {
    expect(zoomLabel(2.7389)).toBe("274%");
  });
});
