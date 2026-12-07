import { describe, expect, it } from "vite-plus/test";

import { moveItem, rovingIndex } from "./rovingIndex.ts";

describe("rovingIndex", () => {
  it("moves down and up a vertical list, wrapping at the ends", () => {
    expect(rovingIndex(0, "ArrowDown", 3, "vertical")).toBe(1);
    expect(rovingIndex(2, "ArrowDown", 3, "vertical")).toBe(0);
    expect(rovingIndex(0, "ArrowUp", 3, "vertical")).toBe(2);
    expect(rovingIndex(1, "ArrowUp", 3, "vertical")).toBe(0);
  });

  it("uses Left/Right for a horizontal strip and ignores Up/Down there", () => {
    expect(rovingIndex(0, "ArrowRight", 3, "horizontal")).toBe(1);
    expect(rovingIndex(0, "ArrowLeft", 3, "horizontal")).toBe(2);
    expect(rovingIndex(0, "ArrowDown", 3, "horizontal")).toBeNull();
    expect(rovingIndex(0, "ArrowRight", 3, "vertical")).toBeNull();
  });

  it("jumps to the ends with Home and End", () => {
    expect(rovingIndex(1, "Home", 4, "vertical")).toBe(0);
    expect(rovingIndex(1, "End", 4, "horizontal")).toBe(3);
  });

  it("enters an unfocused list at the first or last item", () => {
    expect(rovingIndex(-1, "ArrowDown", 3, "vertical")).toBe(0);
    expect(rovingIndex(-1, "ArrowUp", 3, "vertical")).toBe(2);
  });

  it("leaves other keys, and empty lists, alone", () => {
    expect(rovingIndex(0, "Enter", 3, "vertical")).toBeNull();
    expect(rovingIndex(-1, "ArrowDown", 0, "vertical")).toBeNull();
  });
});

describe("moveItem", () => {
  it("moves an item up or down one place", () => {
    expect(moveItem(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], "b", 1)).toEqual(["a", "c", "b"]);
  });

  it("returns null at the ends and for unknown ids", () => {
    expect(moveItem(["a", "b"], "a", -1)).toBeNull();
    expect(moveItem(["a", "b"], "b", 1)).toBeNull();
    expect(moveItem(["a", "b"], "z", 1)).toBeNull();
  });
});
