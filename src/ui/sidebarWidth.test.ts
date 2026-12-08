import { describe, expect, it } from "vite-plus/test";

import {
  DEFAULT_SIDEBAR_WIDTH,
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
  MIN_STAGE_WIDTH,
  clampSidebarWidth,
  keyedSidebarWidth,
  maxSidebarWidth,
  readSidebarWidth,
} from "./sidebarWidth.ts";

const storage = (values: Record<string, string>) => ({
  getItem: (key: string) => values[key] ?? null,
});

describe("clampSidebarWidth", () => {
  it("keeps a width between the minimum and the maximum", () => {
    expect(clampSidebarWidth(100, 1600)).toBe(MIN_SIDEBAR_WIDTH);
    expect(clampSidebarWidth(5000, 1600)).toBe(MAX_SIDEBAR_WIDTH);
    expect(clampSidebarWidth(400.4, 1600)).toBe(400);
  });

  it("leaves the canvas room in a narrow window", () => {
    expect(maxSidebarWidth(900)).toBe(900 - MIN_STAGE_WIDTH);
    expect(clampSidebarWidth(600, 900)).toBe(900 - MIN_STAGE_WIDTH);
  });

  it("never goes under the minimum, however narrow the window", () => {
    expect(clampSidebarWidth(600, 500)).toBe(MIN_SIDEBAR_WIDTH);
  });

  it("falls back to the default for a non-number", () => {
    expect(clampSidebarWidth(Number.NaN, 1600)).toBe(DEFAULT_SIDEBAR_WIDTH);
  });
});

describe("readSidebarWidth", () => {
  it("reads back a stored width", () => {
    expect(readSidebarWidth(storage({ "label-designer:sidebar-width": "412" }))).toBe(412);
  });

  it("uses the default when nothing, or nothing sensible, is stored", () => {
    expect(readSidebarWidth(storage({}))).toBe(DEFAULT_SIDEBAR_WIDTH);
    expect(readSidebarWidth(storage({ "label-designer:sidebar-width": "wide" }))).toBe(
      DEFAULT_SIDEBAR_WIDTH,
    );
    expect(readSidebarWidth(storage({ "label-designer:sidebar-width": "-3" }))).toBe(
      DEFAULT_SIDEBAR_WIDTH,
    );
  });

  it("uses the default when storage is unavailable or throws", () => {
    expect(readSidebarWidth(null)).toBe(DEFAULT_SIDEBAR_WIDTH);
    const throwing = {
      getItem: () => {
        throw new Error("denied");
      },
    };
    expect(readSidebarWidth(throwing)).toBe(DEFAULT_SIDEBAR_WIDTH);
  });
});

describe("keyedSidebarWidth", () => {
  it("widens on ArrowLeft and narrows on ArrowRight, more with Shift", () => {
    expect(keyedSidebarWidth("ArrowLeft", false, 300, 1600)).toBe(316);
    expect(keyedSidebarWidth("ArrowRight", false, 300, 1600)).toBe(284);
    expect(keyedSidebarWidth("ArrowLeft", true, 300, 1600)).toBe(364);
  });

  it("jumps to the ends on Home and End, and back to the default on Enter", () => {
    expect(keyedSidebarWidth("Home", false, 400, 1600)).toBe(MIN_SIDEBAR_WIDTH);
    expect(keyedSidebarWidth("End", false, 400, 1600)).toBe(MAX_SIDEBAR_WIDTH);
    expect(keyedSidebarWidth("Enter", false, 400, 1600)).toBe(DEFAULT_SIDEBAR_WIDTH);
  });

  it("stays inside the limits", () => {
    expect(keyedSidebarWidth("ArrowRight", true, MIN_SIDEBAR_WIDTH, 1600)).toBe(MIN_SIDEBAR_WIDTH);
  });

  it("ignores other keys", () => {
    expect(keyedSidebarWidth("a", false, 300, 1600)).toBeNull();
  });
});
