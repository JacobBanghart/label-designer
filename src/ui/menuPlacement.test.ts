import { describe, expect, it } from "vite-plus/test";

import { placeMenu } from "./menuPlacement.ts";

const phone = { width: 390, height: 844 };
const desktop = { width: 1440, height: 900 };
const menu = { width: 220, height: 160 };

describe("placing a dropdown menu", () => {
  it("right-aligns under its button when there is room, as on desktop", () => {
    const anchor = { left: 1093, right: 1169, top: 59, bottom: 91 };
    expect(placeMenu(anchor, menu, desktop)).toEqual({ left: 949, top: 95, maxHeight: 797 });
  });

  it("pulls a menu that would hang off the left edge back on screen", () => {
    // The Export button near the left of a phone toolbar.
    const anchor = { left: 12, right: 87, top: 200, bottom: 244 };
    const placed = placeMenu(anchor, menu, phone);
    expect(placed.left).toBe(8);
    expect(placed.top).toBe(248);
  });

  it("pulls a menu that would hang off the right edge back on screen", () => {
    const anchor = { left: 300, right: 500, top: 100, bottom: 144 };
    expect(placeMenu(anchor, menu, phone).left).toBe(390 - 8 - 220);
  });

  it("opens upward when there is no room below and more above", () => {
    const anchor = { left: 100, right: 300, top: 780, bottom: 824 };
    const placed = placeMenu(anchor, menu, phone);
    expect(placed.top).toBe(780 - 4 - 160);
  });

  it("caps the height to the room available, so a tall menu scrolls", () => {
    const anchor = { left: 100, right: 300, top: 100, bottom: 144 };
    const placed = placeMenu(anchor, { width: 220, height: 2000 }, phone);
    expect(placed.top).toBe(148);
    expect(placed.maxHeight).toBe(844 - 8 - 148);
  });

  it("keeps the left edge on screen even when the menu is wider than the viewport", () => {
    const anchor = { left: 10, right: 80, top: 10, bottom: 54 };
    expect(placeMenu(anchor, { width: 500, height: 100 }, phone).left).toBe(8);
  });
});
