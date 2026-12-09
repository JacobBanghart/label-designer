import { describe, expect, it } from "vite-plus/test";

import { densityHint, densityWarns } from "./BarcodeInspector.tsx";

describe("densityHint", () => {
  it("says a code is scannable, in plain words", () => {
    expect(densityHint(3, false, 203)).toBe(
      "Scannable at 203 DPI: the thinnest bar is 3 dots (0.38 mm) wide.",
    );
    expect(densityHint(4, true, 203)).toBe(
      "Scannable at 203 DPI: the thinnest square is 4 dots (0.5 mm) wide.",
    );
  });

  it("gives the physical width at the label's own DPI", () => {
    expect(densityHint(3, false, 300)).toBe(
      "Scannable at 300 DPI: the thinnest bar is 3 dots (0.25 mm) wide.",
    );
    expect(densityHint(1, false, 300)).toBe(
      "Too dense to scan reliably: the thinnest bar is 1 dot (0.08 mm) wide. Make it wider.",
    );
  });

  it("warns, with the fix, when bars are a single dot", () => {
    expect(densityHint(1, false, 203)).toBe(
      "Too dense to scan reliably: the thinnest bar is 1 dot (0.13 mm) wide. Make it wider.",
    );
  });

  it("warns when a GS1 logistics symbol is below GS1's minimum bar width", () => {
    expect(densityHint(2, false, 203, 4)).toBe(
      "Below GS1's minimum for logistics labels: the thinnest bar is 2 dots (0.25 mm) wide; " +
        "GS1 asks for at least 0.495 mm (4 dots at 203 DPI). Make it wider.",
    );
    expect(densityWarns(2, 4)).toBe(true);
    expect(densityHint(4, false, 203, 4)).toBe(
      "Scannable at 203 DPI: the thinnest bar is 4 dots (0.5 mm) wide.",
    );
    expect(densityWarns(4, 4)).toBe(false);
    // Other symbologies have no GS1 minimum: two dots is fine.
    expect(densityWarns(2)).toBe(false);
    expect(densityWarns(1)).toBe(true);
  });
});
