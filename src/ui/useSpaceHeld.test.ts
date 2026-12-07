import { describe, expect, it } from "vite-plus/test";

import { claimsSpace } from "./useSpaceHeld.ts";

describe("claimsSpace", () => {
  const base = { isContentEditable: false, insideStage: false, pointerOverStage: false };

  it("never takes a space from a text field, even over the canvas", () => {
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
      expect(claimsSpace({ ...base, tagName, insideStage: true, pointerOverStage: true })).toBe(
        false,
      );
    }
    expect(
      claimsSpace({ ...base, tagName: "DIV", isContentEditable: true, pointerOverStage: true }),
    ).toBe(false);
  });

  it("pans when focus is on the page or the canvas", () => {
    expect(claimsSpace({ ...base, tagName: "BODY" })).toBe(true);
    expect(claimsSpace({ ...base, tagName: "DIV", insideStage: true })).toBe(true);
  });

  it("leaves a focused button its Space press unless the pointer is on the canvas", () => {
    expect(claimsSpace({ ...base, tagName: "BUTTON" })).toBe(false);
    expect(claimsSpace({ ...base, tagName: "BUTTON", pointerOverStage: true })).toBe(true);
  });
});
