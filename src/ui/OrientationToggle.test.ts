import { describe, expect, it } from "vite-plus/test";

import { createDocument } from "../editor/operations.ts";
import { shapeOf } from "./OrientationToggle.tsx";

describe("shapeOf", () => {
  // 2x1 stock is wide in its "portrait" orientation, which is what made the
  // old "Rotate canvas (portrait)" wording read backwards.
  it("names what is on screen, not the stock's nominal orientation", () => {
    const twoByOne = createDocument("2x1");
    expect(shapeOf(twoByOne, "portrait")).toBe("wide");
    expect(shapeOf(twoByOne, "landscape")).toBe("tall");

    const fourBySix = createDocument("4x6");
    expect(shapeOf(fourBySix, "portrait")).toBe("tall");
    expect(shapeOf(fourBySix, "landscape")).toBe("wide");
  });
});
