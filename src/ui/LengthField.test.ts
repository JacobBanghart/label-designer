import { describe, expect, it } from "vite-plus/test";

import { unitToPx } from "../core/units.ts";
import { fineStep, showLength } from "./LengthField.tsx";

describe("LengthField units", () => {
  it("shows device pixels in the chosen unit", () => {
    expect(showLength(203, "in", 203)).toBe(1);
    expect(showLength(4, "px", 203)).toBe(4);
    expect(showLength(8, "mm", 203)).toBe(1);
  });

  // An arrow-key press should change a stroke by about one printer dot.
  it("steps by roughly one dot in every unit", () => {
    expect(unitToPx(fineStep("in"), "in", 203)).toBe(1);
    expect(unitToPx(fineStep("mm"), "mm", 203)).toBe(1);
    expect(fineStep("px")).toBe(1);
  });

  it("round-trips a shown stroke back to the same device pixels", () => {
    for (const px of [1, 2, 3, 5, 12, 40]) {
      for (const unit of ["in", "mm", "px"] as const) {
        expect(unitToPx(showLength(px, unit, 203), unit, 203)).toBe(px);
      }
    }
  });
});
