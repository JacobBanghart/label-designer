import { describe, expect, it } from "vite-plus/test";

import { resetScroll } from "./useTabScrollReset.ts";

describe("sidebar scroll across tabs", () => {
  it("opens a different tab at its top", () => {
    const panel = { scrollTop: 420 };
    expect(resetScroll(panel, "design", "printer")).toBe(true);
    expect(panel.scrollTop).toBe(0);
  });

  it("keeps the scroll while the tab stays the same", () => {
    const panel = { scrollTop: 420 };
    expect(resetScroll(panel, "design", "design")).toBe(false);
    expect(panel.scrollTop).toBe(420);
  });
});
