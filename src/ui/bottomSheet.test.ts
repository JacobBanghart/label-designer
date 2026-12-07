import { describe, expect, it } from "vite-plus/test";

import {
  clampHeight,
  cycleSnap,
  FLICK_SPEED,
  FULL_GAP_PX,
  handleLabel,
  PEEK_PX,
  settleSnap,
  sheetReducer,
  snapHeights,
  stepSnap,
  type SheetState,
} from "./bottomSheet.ts";

describe("sheet snap heights", () => {
  it("peeks, halves and nearly fills a phone's body", () => {
    // 390x844: the body under the two-row toolbar is about 740px tall.
    const heights = snapHeights(740);
    expect(heights.peek).toBe(PEEK_PX);
    expect(heights.half).toBe(355);
    expect(heights.full).toBe(740 - FULL_GAP_PX);
    expect(heights.peek).toBeLessThan(heights.half);
    expect(heights.half).toBeLessThan(heights.full);
  });

  it("stays in order on a body too short for all three", () => {
    const heights = snapHeights(150);
    expect(heights.peek).toBeLessThanOrEqual(heights.half);
    expect(heights.half).toBeLessThanOrEqual(heights.full);
    expect(heights.full).toBeLessThanOrEqual(150);
  });

  it("keeps a dragged height between peek and full", () => {
    const heights = snapHeights(740);
    expect(clampHeight(10, heights)).toBe(heights.peek);
    expect(clampHeight(2000, heights)).toBe(heights.full);
    expect(clampHeight(400, heights)).toBe(400);
  });
});

describe("where a released drag settles", () => {
  const heights = snapHeights(740);

  it("goes to the nearest snap on a slow release", () => {
    expect(settleSnap(120, 0, heights)).toBe("peek");
    expect(settleSnap(330, 0.1, heights)).toBe("half");
    expect(settleSnap(560, -0.1, heights)).toBe("full");
  });

  it("follows a flick to the next snap the way it was thrown", () => {
    // Just above peek, flicked up: half, not back down to the nearer peek.
    expect(settleSnap(110, FLICK_SPEED, heights)).toBe("half");
    // Just under full, flicked down: half.
    expect(settleSnap(600, -FLICK_SPEED * 2, heights)).toBe("half");
    // A flick past the last snap stays there.
    expect(settleSnap(heights.full, FLICK_SPEED * 3, heights)).toBe("full");
  });
});

describe("stepping the sheet from its handle", () => {
  it("steps with the arrow keys, stopping at the ends", () => {
    expect(stepSnap("peek", 1)).toBe("half");
    expect(stepSnap("half", 1)).toBe("full");
    expect(stepSnap("full", 1)).toBe("full");
    expect(stepSnap("half", -1)).toBe("peek");
    expect(stepSnap("peek", -1)).toBe("peek");
  });

  it("climbs on a tap, and from the top goes back down to a peek", () => {
    expect(cycleSnap("peek")).toBe("half");
    expect(cycleSnap("half")).toBe("full");
    expect(cycleSnap("full")).toBe("peek");
  });

  it("is named for what a press does", () => {
    expect(handleLabel("peek")).toBe("Raise the panel");
    expect(handleLabel("full")).toBe("Lower the panel");
  });
});

describe("when the sheet moves by itself", () => {
  const peek: SheetState = { snap: "peek", auto: false };

  it("rises to half for a selection, and drops back when it is cleared", () => {
    const raised = sheetReducer(peek, { type: "selected" });
    expect(raised).toEqual({ snap: "half", auto: true });
    expect(sheetReducer(raised, { type: "cleared" })).toEqual(peek);
  });

  it("stays where the hand put it", () => {
    const half = sheetReducer(peek, { type: "set", snap: "half" });
    expect(sheetReducer(half, { type: "selected" })).toBe(half);
    expect(sheetReducer(half, { type: "cleared" })).toBe(half);
    const full = sheetReducer(peek, { type: "set", snap: "full" });
    expect(sheetReducer(full, { type: "selected" })).toBe(full);
  });

  it("rises from a peek when a tab is opened", () => {
    expect(sheetReducer(peek, { type: "tab" })).toEqual({ snap: "half", auto: false });
  });

  it("keeps a selection's reason when the selection switches the tab", () => {
    const raised = sheetReducer(peek, { type: "selected" });
    const tabbed = sheetReducer(raised, { type: "tab" });
    expect(sheetReducer(tabbed, { type: "cleared" })).toEqual(peek);
  });
});
