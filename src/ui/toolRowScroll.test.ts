import { describe, expect, it } from "vite-plus/test";

import { overflowEdges, scrollStep } from "./toolRowScroll.ts";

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
