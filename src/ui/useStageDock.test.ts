import { describe, expect, it } from "vite-plus/test";

import { fitMargin } from "./useStageDock.ts";

describe("fitMargin", () => {
  it("leaves room above the label for the rotate handle at desktop widths", () => {
    const margin = fitMargin(true, false);
    expect(typeof margin === "number" ? margin : margin.y).toBeGreaterThanOrEqual(2 * (28 + 6));
  });

  it("leaves more for the larger touch handle", () => {
    const mouse = fitMargin(true, false);
    const touch = fitMargin(true, true);
    expect(typeof touch === "number" ? touch : touch.y).toBeGreaterThan(
      typeof mouse === "number" ? mouse : mouse.y,
    );
  });

  it("keeps the phone layout's margin as it was", () => {
    expect(fitMargin(false, true)).toBe(48);
    expect(fitMargin(false, false)).toBe(48);
  });
});
