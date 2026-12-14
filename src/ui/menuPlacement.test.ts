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

describe("a long list that prefers to open downward (the font picker)", () => {
  // The font picker's button halfway down a desktop inspector.
  const viewport = { width: 1280, height: 800 };
  const anchor = { left: 1017, right: 1264, top: 409, bottom: 443 };
  const fonts = { width: 242, height: 397 };

  it("flips up over the toolbar without a minimum, as it did", () => {
    expect(placeMenu(anchor, fonts, viewport).top).toBeLessThan(anchor.top - fonts.height + 1);
  });

  it("opens downward and scrolls when there is enough room below", () => {
    const placed = placeMenu(anchor, fonts, viewport, 8, 200);
    expect(placed.top).toBe(447);
    expect(placed.maxHeight).toBe(800 - 8 - 447);
  });

  it("opens downward at full height when it fits", () => {
    const high = { left: 1017, right: 1264, top: 200, bottom: 234 };
    expect(placeMenu(high, fonts, viewport, 8, 200)).toEqual({
      left: 1264 - 242,
      top: 238,
      maxHeight: 800 - 8 - 238,
    });
  });

  it("still flips up when the room below is under the minimum and above is bigger", () => {
    const low = { left: 100, right: 300, top: 700, bottom: 734 };
    const placed = placeMenu(low, fonts, viewport, 8, 200);
    expect(placed.top).toBe(700 - 4 - 397);
    expect(placed.top).toBeGreaterThanOrEqual(8);
  });

  it("stays inside a phone screen either way", () => {
    for (const top of [100, 400, 700]) {
      const button = { left: 16, right: 374, top, bottom: top + 44 };
      const placed = placeMenu(button, fonts, phone, 8, 200);
      expect(placed.left).toBeGreaterThanOrEqual(8);
      expect(placed.left + fonts.width).toBeLessThanOrEqual(phone.width - 8);
      expect(placed.top).toBeGreaterThanOrEqual(8);
      expect(placed.top + Math.min(fonts.height, placed.maxHeight)).toBeLessThanOrEqual(
        phone.height - 8,
      );
    }
  });
});
