import { describe, expect, it } from "vite-plus/test";

import { reorderHint, rowMoves } from "./reorderMoves.ts";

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
  it("names the buttons, not drag or Alt, under a finger", () => {
    for (const what of ["layers", "labels"] as const) {
      expect(reorderHint(true, what)).not.toMatch(/drag|alt/i);
      expect(reorderHint(true, what)).toMatch(/↑/);
    }
  });

  it("keeps the drag and keyboard hint with a mouse", () => {
    expect(reorderHint(false, "layers")).toMatch(/Drag or Alt\+↑\/↓/);
    expect(reorderHint(false, "labels")).toMatch(/Alt\+↑/);
  });
});
