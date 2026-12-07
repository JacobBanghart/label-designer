import { describe, expect, it } from "vite-plus/test";

import {
  CHEVRON_PX,
  chevronScrollLeft,
  edgeCuts,
  overflowEdges,
  scrollStep,
} from "./toolRowScroll.ts";

describe("tool row overflow", () => {
  it("shows nothing when every tool fits", () => {
    expect(overflowEdges({ scrollLeft: 0, clientWidth: 600, scrollWidth: 600 })).toEqual({
      start: false,
      end: false,
    });
  });

  it("points past the end of a row that starts at the beginning", () => {
    expect(overflowEdges({ scrollLeft: 0, clientWidth: 366, scrollWidth: 700 })).toEqual({
      start: false,
      end: true,
    });
  });

  it("points both ways in the middle", () => {
    expect(overflowEdges({ scrollLeft: 150, clientWidth: 366, scrollWidth: 700 })).toEqual({
      start: true,
      end: true,
    });
  });

  it("points back only at the end, allowing for fractional scroll positions", () => {
    expect(overflowEdges({ scrollLeft: 333.5, clientWidth: 366, scrollWidth: 700 })).toEqual({
      start: true,
      end: false,
    });
  });

  it("scrolls most of a row's width per step", () => {
    expect(scrollStep(366)).toBe(256);
    expect(scrollStep(0)).toBe(1);
  });
});

describe("where the row stops short of a chevron", () => {
  // The phone row at 360px: Select, Multi-select, Text, Image, Barcode, ...
  const chips = [
    { left: 2, right: 61 },
    { left: 67, right: 162 },
    { left: 168, right: 214 },
    { left: 220, right: 281 },
    { left: 287, right: 372 },
    { left: 378, right: 426 },
  ];

  it("ends after the last tool that fits whole before the end chevron", () => {
    // Barcode (287-372) would sit under the chevron at 296-336: it is hidden whole.
    expect(edgeCuts(chips, 336, { start: false, end: true })).toEqual({ start: 0, end: 336 - 281 });
  });

  it("starts at the first whole tool after the start chevron", () => {
    const scrolled = chips.map((c) => ({ left: c.left - 200, right: c.right - 200 }));
    // Image (20-81) is cut by the chevron; Barcode at 87 is the first whole one.
    expect(edgeCuts(scrolled, 336, { start: true, end: false })).toEqual({ start: 87, end: 0 });
  });

  it("always leaves the chevron its strip", () => {
    const exact = [{ left: 0, right: 336 - CHEVRON_PX }];
    expect(edgeCuts(exact, 336, { start: false, end: true }).end).toBe(CHEVRON_PX);
  });

  it("cuts nothing at an edge with nothing beyond it", () => {
    expect(edgeCuts(chips, 336, { start: false, end: false })).toEqual({ start: 0, end: 0 });
  });

  it("never hides the whole row", () => {
    expect(edgeCuts([{ left: 0, right: 300 }], 60, { start: true, end: true })).toEqual({
      start: 0,
      end: 0,
    });
  });
});

describe("where a chevron tap scrolls to", () => {
  // Select, Multi-select, Text, Image, Barcode, Rect, Ellipse, Line, Arrow, Pen.
  const widths = [59, 95, 46, 61, 85, 48, 60, 46, 58, 46];
  const layout = (scrollLeft: number) => {
    let x = 2 - scrollLeft;
    return widths.map((w) => {
      const chip = { left: x, right: x + w };
      x += w + 6;
      return chip;
    });
  };
  const box = (scrollLeft: number) => ({ scrollLeft, clientWidth: 366, scrollWidth: 670 });

  it("brings the first hidden tool in whole, just past the start chevron", () => {
    const target = chevronScrollLeft(layout(0), box(0), 1);
    const barcode = layout(target)[4]!;
    expect(barcode.left).toBeGreaterThanOrEqual(CHEVRON_PX);
    expect(barcode.right).toBeLessThanOrEqual(366 - CHEVRON_PX);
  });

  it("brings the last tool hidden at the start back whole", () => {
    const end = 670 - 366;
    const target = chevronScrollLeft(layout(end), box(end), -1);
    const index = layout(end).findLastIndex((chip) => chip.left < CHEVRON_PX);
    const back = layout(target)[index]!;
    expect(back.right).toBeLessThanOrEqual(366 - CHEVRON_PX);
    expect(back.left).toBeGreaterThanOrEqual(0);
  });

  it("stays within the row", () => {
    expect(chevronScrollLeft(layout(300), box(300), 1)).toBeLessThanOrEqual(304);
    expect(chevronScrollLeft(layout(10), box(10), -1)).toBeGreaterThanOrEqual(0);
  });
});
