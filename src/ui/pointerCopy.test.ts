import { describe, expect, it } from "vite-plus/test";

import { enlargeHint, nothingSelectedHint, textGestureTip } from "./pointerCopy.ts";

describe("pointer copy", () => {
  it("never says click on a touch screen", () => {
    for (const hint of [nothingSelectedHint(true), enlargeHint(true), textGestureTip(true)]) {
      expect(hint).not.toMatch(/click/i);
      expect(hint).not.toMatch(/scroll over/i);
    }
  });

  it("keeps the mouse wording on a desktop", () => {
    expect(nothingSelectedHint(false)).toMatch(/click one on the label/);
    expect(enlargeHint(false)).toBe("Click to enlarge.");
    expect(textGestureTip(false)).toMatch(/double-click it, or press Enter/);
  });

  it("tells a finger how to type on the label", () => {
    expect(nothingSelectedHint(true)).toMatch(/tap one on the label/);
    expect(textGestureTip(true)).toMatch(/double-tap/);
  });
});
