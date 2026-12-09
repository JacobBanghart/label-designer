import { describe, expect, it } from "vite-plus/test";

import { isSelectConfirmKey, isSelectNavigationKey } from "./selectKeys.ts";

const key = (k: string, mods: Partial<Record<"altKey" | "ctrlKey" | "metaKey", boolean>> = {}) => ({
  key: k,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  ...mods,
});

describe("isSelectNavigationKey", () => {
  it("counts the keys that step a closed select", () => {
    for (const k of [
      "ArrowDown",
      "ArrowUp",
      "ArrowLeft",
      "ArrowRight",
      "Home",
      "End",
      "PageUp",
      "PageDown",
    ]) {
      expect(isSelectNavigationKey(key(k))).toBe(true);
    }
  });

  it("counts type-ahead letters, in any script", () => {
    expect(isSelectNavigationKey(key("c"))).toBe(true);
    expect(isSelectNavigationKey(key("B"))).toBe(true);
    expect(isSelectNavigationKey(key("カ"))).toBe(true);
  });

  it("leaves out Alt+Down, which opens the list, and shortcuts", () => {
    expect(isSelectNavigationKey(key("ArrowDown", { altKey: true }))).toBe(false);
    expect(isSelectNavigationKey(key("s", { ctrlKey: true }))).toBe(false);
    expect(isSelectNavigationKey(key("z", { metaKey: true }))).toBe(false);
  });

  it("leaves out the keys that confirm or leave", () => {
    for (const k of ["Enter", " ", "Tab", "Escape", "Shift"]) {
      expect(isSelectNavigationKey(key(k))).toBe(false);
    }
  });
});

describe("isSelectConfirmKey", () => {
  it("is Enter or Space", () => {
    expect(isSelectConfirmKey("Enter")).toBe(true);
    expect(isSelectConfirmKey(" ")).toBe(true);
    expect(isSelectConfirmKey("ArrowDown")).toBe(false);
  });
});
