import { describe, expect, it } from "vite-plus/test";

import { scrollCue } from "./modalScroll.ts";

describe("scrollCue", () => {
  it("is empty when everything fits", () => {
    expect(scrollCue(0, 400, 400)).toBe("");
  });

  it("points down at the top of a long dialog, up at its end, both between", () => {
    expect(scrollCue(0, 1000, 400)).toBe("down");
    expect(scrollCue(300, 1000, 400)).toBe("up down");
    expect(scrollCue(600, 1000, 400)).toBe("up");
  });

  it("ignores subpixel leftovers at either end", () => {
    expect(scrollCue(1, 1000, 400)).toBe("down");
    expect(scrollCue(599.5, 1000, 400)).toBe("up");
  });
});
