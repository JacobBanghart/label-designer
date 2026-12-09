import { describe, expect, it } from "vite-plus/test";

import { initialUnit } from "./useDisplayUnit.ts";

describe("initialUnit", () => {
  it("starts a new visitor in their region's unit", () => {
    expect(initialUnit(null, ["en-US", "es"], false)).toBe("in");
    expect(initialUnit(null, ["de-DE", "en"], false)).toBe("mm");
    expect(initialUnit(null, ["en-GB"], false)).toBe("mm");
    expect(initialUnit(null, ["ja"], false)).toBe("mm");
  });

  it("never changes a saved choice", () => {
    expect(initialUnit("in", ["de-DE"], false)).toBe("in");
    expect(initialUnit("px", ["fr"], true)).toBe("px");
    expect(initialUnit("mm", ["en-US"], true)).toBe("mm");
  });

  // Inches were the only default before; a returning visitor keeps them.
  it("keeps inches for someone who already has labels", () => {
    expect(initialUnit(null, ["de-DE"], true)).toBe("in");
  });

  it("ignores a stored value that is not a unit", () => {
    expect(initialUnit("furlongs", ["nl"], false)).toBe("mm");
  });
});
