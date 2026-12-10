import { describe, expect, it } from "vite-plus/test";

import { canReorderLabels, reorderHint, reorderModeKey, rowMoves } from "./reorderMoves.ts";

describe("which way a row can move", () => {
  const order = ["a", "b", "c"];

  it("moves either way from the middle", () => {
    expect(rowMoves(order, "b")).toEqual({ up: true, down: true });
  });

  it("stops at the ends", () => {
    expect(rowMoves(order, "a")).toEqual({ up: false, down: true });
    expect(rowMoves(order, "c")).toEqual({ up: true, down: false });
  });

  it("cannot move a lone row, a missing one, or any in a locked list", () => {
    expect(rowMoves(["a"], "a")).toEqual({ up: false, down: false });
    expect(rowMoves(order, "z")).toEqual({ up: false, down: false });
    // A filtered label list has gaps, so a position in it means nothing.
    expect(rowMoves(order, "b", true)).toEqual({ up: false, down: false });
  });
});

describe("the reorder hint", () => {
  it("names the buttons or Reorder, not drag or Alt, under a finger", () => {
    for (const what of ["layers", "labels"] as const) {
      expect(reorderHint(true, what)).not.toMatch(/drag|alt/i);
    }
    expect(reorderHint(true, "layers")).toMatch(/↑/);
  });

  it("keeps the drag and keyboard hint with a mouse", () => {
    expect(reorderHint(false, "layers")).toMatch(/Drag or Alt\+↑\/↓/);
    expect(reorderHint(false, "labels")).toMatch(/Alt\+↑/);
  });

  it("points the Labels list at its Reorder button", () => {
    expect(reorderHint(false, "labels")).toBe("Drag, press Alt+↑ / Alt+↓, or choose Reorder.");
    expect(reorderHint(true, "labels")).toMatch(/Reorder/);
  });

  it("says how to finish while the Labels list is reordering", () => {
    expect(reorderHint(false, "labels", true)).toMatch(/Done or Esc/);
    expect(reorderHint(true, "labels", true)).toMatch(/↑.*Done/);
    expect(reorderHint(true, "labels", true)).not.toMatch(/drag|alt|esc/i);
    // Layers has no Reorder mode.
    expect(reorderHint(false, "layers", true)).toBe(reorderHint(false, "layers"));
  });
});

describe("the Labels list's Reorder mode", () => {
  it("is offered with two or more labels and no filter", () => {
    expect(canReorderLabels(0, false)).toBe(false);
    expect(canReorderLabels(1, false)).toBe(false);
    expect(canReorderLabels(2, false)).toBe(true);
    expect(canReorderLabels(5, true)).toBe(false);
  });

  it("is left with Escape, and only while it is on", () => {
    expect(reorderModeKey("Escape", true)).toBe("leave");
    expect(reorderModeKey("Escape", false)).toBeNull();
    expect(reorderModeKey("Enter", true)).toBeNull();
    expect(reorderModeKey("ArrowUp", true)).toBeNull();
  });
});
