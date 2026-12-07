import { describe, expect, it } from "vite-plus/test";

import { visibleAppHeight } from "./useKeyboardViewport.ts";

describe("visibleAppHeight", () => {
  it("sizes a phone's app to what the keyboard leaves visible", () => {
    expect(visibleAppHeight({ height: 508.4, scale: 1 }, true)).toBe(508);
  });

  it("leaves a desktop alone", () => {
    expect(visibleAppHeight({ height: 900, scale: 1 }, false)).toBeNull();
  });

  it("leaves a pinch-zoomed page alone", () => {
    expect(visibleAppHeight({ height: 300, scale: 2 }, true)).toBeNull();
  });
});
