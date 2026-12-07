import { describe, expect, it } from "vite-plus/test";

import { TOUCH_GESTURES } from "./touchHelp.ts";

describe("touch gestures help", () => {
  it("covers the gestures that have no on-screen trace", () => {
    const text = TOUCH_GESTURES.map((g) => `${g.gesture} ${g.action}`).join("\n");
    expect(text).toMatch(/Double-tap/);
    expect(text).toMatch(/Long-press/);
    expect(text).toMatch(/Pinch/);
    expect(text).toMatch(/Pan/);
  });

  it("speaks to a finger, not a mouse", () => {
    for (const { gesture, action } of TOUCH_GESTURES) {
      expect(`${gesture} ${action}`).not.toMatch(/click|right-drag|scroll over/i);
    }
  });
});
