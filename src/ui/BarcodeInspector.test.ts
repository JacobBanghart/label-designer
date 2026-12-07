import { describe, expect, it } from "vite-plus/test";

import { densityHint } from "./BarcodeInspector.tsx";

describe("densityHint", () => {
  it("says a code is scannable, in plain words", () => {
    expect(densityHint(3, false, 203)).toBe(
      "Scannable at 203 DPI: the thinnest bar is 3 dots wide.",
    );
    expect(densityHint(4, true, 203)).toBe(
      "Scannable at 203 DPI: the thinnest square is 4 dots wide.",
    );
  });

  it("warns, with the fix, when bars are a single dot", () => {
    expect(densityHint(1, false, 203)).toBe(
      "Too dense to scan reliably: the thinnest bar is 1 dot wide. Make it wider.",
    );
  });
});
