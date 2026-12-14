import { describe, expect, it } from "vite-plus/test";

import { inView, panAfterResize, revealShift, toScreen, type View } from "./revealSelection.ts";

/** A 4x6 label at 203 DPI. */
const label = { width: 812, height: 1218 };
const margins = { top: 48, right: 16, bottom: 16, left: 16 };
/** The price line near the bottom of the label. */
const price = { left: 60, top: 1000, right: 460, bottom: 1080 };

/** A phone's stage with the sheet peeking, zoomed to 67%. */
const peek: View = { stage: { width: 390, height: 650 }, scale: 0.67, pan: { x: 0, y: 0 } };

describe("where a label box lands on the stage", () => {
  it("centres the label, then pans", () => {
    const view: View = { stage: { width: 400, height: 600 }, scale: 0.5, pan: { x: 0, y: 0 } };
    // 812 x 1218 at 0.5 is 406 x 609: 3px off each side, 4.5px above and below.
    expect(toScreen({ left: 0, top: 0, right: 812, bottom: 1218 }, label, view)).toEqual({
      left: -3,
      top: -4.5,
      right: 403,
      bottom: 604.5,
    });
    const panned = { ...view, pan: { x: 10, y: -20 } };
    expect(toScreen({ left: 0, top: 0, right: 2, bottom: 2 }, label, panned)).toEqual({
      left: 7,
      top: -24.5,
      right: 8,
      bottom: -23.5,
    });
  });

  it("knows whether any of a box is on the stage", () => {
    const stage = { width: 100, height: 100 };
    expect(inView({ left: 10, top: 10, right: 20, bottom: 20 }, stage)).toBe(true);
    expect(inView({ left: 90, top: 90, right: 120, bottom: 120 }, stage)).toBe(true);
    expect(inView({ left: 10, top: 100, right: 20, bottom: 140 }, stage)).toBe(false);
    expect(inView({ left: -50, top: 10, right: 0, bottom: 20 }, stage)).toBe(false);
  });
});

describe("the shift that reveals a box", () => {
  const stage = { width: 390, height: 400 };

  it("is nothing when the box is already inside the margins", () => {
    expect(revealShift({ left: 20, top: 60, right: 300, bottom: 300 }, stage, margins)).toEqual({
      x: 0,
      y: 0,
    });
  });

  it("moves a box below the edge up just far enough", () => {
    expect(revealShift({ left: 20, top: 450, right: 300, bottom: 500 }, stage, margins)).toEqual({
      x: 0,
      y: 400 - 16 - 500,
    });
  });

  it("moves a box above the edge down past the rotate handle's room", () => {
    expect(revealShift({ left: 20, top: -30, right: 300, bottom: 10 }, stage, margins).y).toBe(
      48 + 30,
    );
  });

  it("moves sideways too", () => {
    expect(revealShift({ left: 380, top: 100, right: 420, bottom: 140 }, stage, margins).x).toBe(
      390 - 16 - 420,
    );
  });

  it("shows the top of a box too tall to fit, unless it already fills the view", () => {
    expect(revealShift({ left: 20, top: 300, right: 300, bottom: 1000 }, stage, margins).y).toBe(
      48 - 300,
    );
    expect(revealShift({ left: 20, top: -100, right: 300, bottom: 1000 }, stage, margins).y).toBe(
      0,
    );
  });
});

describe("panning after the stage shrinks", () => {
  it("keeps the tapped price in view as the sheet rises", () => {
    const before = toScreen(price, label, peek);
    expect(inView(before, peek.stage)).toBe(true);
    // The sheet at half height: the stage loses 270px.
    const half: View = { ...peek, stage: { width: 390, height: 380 } };
    expect(toScreen(price, label, half).top).toBeGreaterThan(380); // hidden, as reported

    const shift = panAfterResize(price, label, peek, half, margins)!;
    expect(shift.x).toBe(0);
    const after = toScreen(price, label, { ...half, pan: { x: 0, y: peek.pan.y + shift.y } });
    expect(after.bottom).toBeCloseTo(380 - 16);
    expect(after.top).toBeGreaterThanOrEqual(48);
  });

  it("keeps editing text in view when the keyboard opens", () => {
    const sheet: View = { ...peek, stage: { width: 390, height: 380 }, pan: { x: 0, y: -100 } };
    expect(inView(toScreen(price, label, sheet), sheet.stage)).toBe(true);
    const keyboard: View = { ...sheet, stage: { width: 390, height: 120 } };
    const shift = panAfterResize(price, label, sheet, keyboard, margins);
    expect(shift).not.toBeNull();
    const after = toScreen(price, label, { ...keyboard, pan: { x: 0, y: sheet.pan.y + shift!.y } });
    expect(inView(after, keyboard.stage)).toBe(true);
  });

  it("keeps the user's sideways framing when only the height shrinks", () => {
    // At 67% the label is wider than the phone: the price runs off the left.
    expect(toScreen(price, label, peek).left).toBeLessThan(0);
    const half: View = { ...peek, stage: { width: 390, height: 380 } };
    expect(panAfterResize(price, label, peek, half, margins)!.x).toBe(0);
  });

  it("corrects sideways when the stage gets narrower", () => {
    const right = { left: 600, top: 100, right: 700, bottom: 150 };
    const view: View = { stage: { width: 600, height: 600 }, scale: 1, pan: { x: 0, y: 500 } };
    const narrow: View = { ...view, stage: { width: 300, height: 600 } };
    expect(inView(toScreen(right, label, view), view.stage)).toBe(true);
    const shift = panAfterResize(right, label, view, narrow, margins)!;
    expect(shift.y).toBe(0);
    expect(toScreen(right, label, { ...narrow, pan: { x: shift.x, y: 500 } }).right).toBe(300 - 16);
  });

  it("leaves a selection the user panned out of sight where it is", () => {
    const away: View = { ...peek, pan: { x: 0, y: 400 } };
    expect(inView(toScreen(price, label, away), away.stage)).toBe(false);
    const half: View = { ...away, stage: { width: 390, height: 380 } };
    expect(panAfterResize(price, label, away, half, margins)).toBeNull();
  });

  it("does nothing when the stage grows, or nothing is selected", () => {
    const half: View = { ...peek, stage: { width: 390, height: 380 } };
    expect(panAfterResize(price, label, half, peek, margins)).toBeNull();
    expect(panAfterResize(null, label, peek, half, margins)).toBeNull();
  });

  it("does nothing when the selection stays in view anyway", () => {
    const top = { left: 60, top: 100, right: 460, bottom: 180 };
    const view: View = { ...peek, pan: { x: 0, y: 200 } };
    const half: View = { ...view, stage: { width: 390, height: 380 } };
    expect(panAfterResize(top, label, view, half, margins)).toBeNull();
  });

  it("does nothing on the first measurement, from no size at all", () => {
    const unmeasured: View = { ...peek, stage: { width: 0, height: 0 } };
    expect(panAfterResize(price, label, unmeasured, peek, margins)).toBeNull();
  });
});
