import { describe, expect, it } from "vite-plus/test";

import {
  contentBounds,
  fitContain,
  padRect,
  rotateRectClockwise,
  wantsRotation,
} from "./pdfFit.ts";

/** A white RGBA buffer with the given pixels painted black. */
function page(width: number, height: number, black: Array<[number, number]>): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [x, y] of black) {
    const i = (y * width + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 0;
  }
  return data;
}

describe("contentBounds", () => {
  it("boxes the dark pixels, exclusive on the far edges", () => {
    const data = page(10, 8, [
      [2, 3],
      [6, 5],
    ]);

    expect(contentBounds(data, 10, 8)).toEqual({ x0: 2, y0: 3, x1: 7, y1: 6 });
  });

  it("returns null for a blank page", () => {
    expect(contentBounds(page(10, 8, []), 10, 8)).toBeNull();
  });

  it("ignores near-white noise and transparent pixels", () => {
    // Anti-aliased page edges render a hair below white; counting them would
    // stretch the box to the whole page and defeat the crop.
    const data = page(4, 4, [[1, 1]]);
    data.set([240, 240, 240, 255], 0);
    data.set([0, 0, 0, 0], (3 * 4 + 3) * 4);

    expect(contentBounds(data, 4, 4)).toEqual({ x0: 1, y0: 1, x1: 2, y1: 2 });
  });
});

describe("padRect", () => {
  it("grows on every side but stays inside the page", () => {
    expect(padRect({ x0: 2, y0: 2, x1: 8, y1: 8 }, 5, 10, 10)).toEqual({
      x0: 0,
      y0: 0,
      x1: 10,
      y1: 10,
    });
  });
});

describe("rotateRectClockwise", () => {
  it("moves the top-left of the page to the top-right", () => {
    // A 10-unit square at the top-left of a 100x200 page. After a clockwise
    // turn the page is 200 wide, and the square sits against its right edge.
    expect(rotateRectClockwise({ x0: 0, y0: 0, x1: 10, y1: 10 }, 200)).toEqual({
      x0: 190,
      y0: 0,
      x1: 200,
      y1: 10,
    });
  });

  it("swaps width and height", () => {
    const turned = rotateRectClockwise({ x0: 5, y0: 20, x1: 65, y1: 50 }, 100);

    expect(turned.x1 - turned.x0).toBe(30);
    expect(turned.y1 - turned.y0).toBe(60);
  });
});

describe("wantsRotation", () => {
  it("turns landscape content onto a portrait label", () => {
    expect(wantsRotation(6, 4, 812, 1218)).toBe(true);
  });

  it("leaves content that already matches alone", () => {
    expect(wantsRotation(4, 6, 812, 1218)).toBe(false);
  });

  it("does not turn near-square content for a marginal gain", () => {
    // Turning flips the reading direction; it has to buy real size to be worth it.
    expect(wantsRotation(100, 98, 812, 1218)).toBe(false);
  });
});

describe("fitContain", () => {
  it("scales up to fill the box, preserving aspect", () => {
    expect(fitContain(4, 6, 812, 1218)).toEqual({ width: 812, height: 1218 });
  });

  it("scales down, limited by the tighter side", () => {
    const { width, height } = fitContain(2000, 1000, 812, 1218);

    expect(width).toBe(812);
    expect(height).toBe(406);
  });

  it("never exceeds the box through rounding", () => {
    const { width, height } = fitContain(3, 7, 812, 1218);

    expect(width).toBeLessThanOrEqual(812);
    expect(height).toBeLessThanOrEqual(1218);
  });
});
