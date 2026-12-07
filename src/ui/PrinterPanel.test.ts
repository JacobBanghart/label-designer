import { describe, expect, it } from "vite-plus/test";

import { DEFAULT_TSPL_SETTINGS } from "../core/tspl.ts";
import { sameSettings } from "./PrinterPanel.tsx";

describe("sameSettings", () => {
  // Reset to defaults is disabled when there is nothing to reset.
  it("is true for equal settings and false when any field differs", () => {
    expect(sameSettings(DEFAULT_TSPL_SETTINGS, { ...DEFAULT_TSPL_SETTINGS })).toBe(true);
    expect(sameSettings(DEFAULT_TSPL_SETTINGS, { ...DEFAULT_TSPL_SETTINGS, offsetXDots: 4 })).toBe(
      false,
    );
  });
});
