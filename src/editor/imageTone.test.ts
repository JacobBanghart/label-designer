import { describe, expect, it } from "vite-plus/test";

import { createDocument } from "./operations.ts";
import { createImageElement } from "./importImage.ts";
import { inkReport, isContinuousTone, losesMostInk } from "./imageTone.ts";

const W = 64;
const H = 64;

function pixels(colour: (x: number, y: number) => [number, number, number, number?]) {
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [r, g, b, a = 255] = colour(x, y);
      rgba.set([r, g, b, a], (y * W + x) * 4);
    }
  }
  return rgba;
}

/** A smooth diagonal gradient with a little noise: photo-like. */
const photo = pixels((x, y) => {
  const v = Math.round(((x + y) / (W + H)) * 255 + ((x * 7 + y * 13) % 9) - 4);
  return [v, v, v];
});
/** Black text-ish bars on white, with a grey anti-aliased edge column. */
const lineArt = pixels((x) =>
  x % 8 < 3 ? [0, 0, 0] : x % 8 === 3 ? [128, 128, 128] : [255, 255, 255],
);
/** A flat orange logo on white. */
const orangeLogo = pixels((x, y) =>
  x > 8 && x < 56 && y > 8 && y < 56 ? [255, 140, 0] : [255, 255, 255],
);

describe("isContinuousTone", () => {
  it("calls a photograph continuous-tone", () => {
    expect(isContinuousTone(photo, W, H)).toBe(true);
  });

  it("calls line art, and a flat mid-tone logo, line art", () => {
    expect(isContinuousTone(lineArt, W, H)).toBe(false);
    expect(isContinuousTone(orangeLogo, W, H)).toBe(false);
    expect(
      isContinuousTone(
        pixels(() => [255, 255, 255]),
        W,
        H,
      ),
    ).toBe(false);
  });
});

describe("inkReport", () => {
  const lineArtMode = { halftone: "threshold", threshold: 128, invert: false } as const;
  const photoMode = { halftone: "dither", threshold: 128, invert: false } as const;

  it("an orange logo thresholded loses all its ink", () => {
    const report = inkReport(orangeLogo, W, H, lineArtMode);
    expect(report.printedInk).toBe(0);
    expect(losesMostInk(report, W, H)).toBe(true);
  });

  it("dithered, the same logo keeps its ink", () => {
    const report = inkReport(orangeLogo, W, H, photoMode);
    expect(losesMostInk(report, W, H)).toBe(false);
    expect(report.kept).toBeGreaterThan(0.8);
  });

  it("black line art keeps its ink, and a blank image raises nothing", () => {
    expect(losesMostInk(inkReport(lineArt, W, H, lineArtMode), W, H)).toBe(false);
    const blank = pixels(() => [255, 255, 255]);
    expect(losesMostInk(inkReport(blank, W, H, lineArtMode), W, H)).toBe(false);
  });

  it("measures the shown ink of an inverted image the way the canvas shows it", () => {
    const white = pixels(() => [255, 255, 255]);
    const report = inkReport(white, W, H, { ...lineArtMode, invert: true });
    expect(report.shownInk).toBeCloseTo(W * H);
    expect(report.printedInk).toBe(W * H);
  });
});

describe("createImageElement", () => {
  const imported = { src: "data:image/png;base64,", widthPx: 100, heightPx: 100 };

  it("starts a photo dithered and line art thresholded", () => {
    const doc = createDocument();
    expect(createImageElement(doc, { ...imported, photo: true }).halftone).toBe("dither");
    expect(createImageElement(doc, { ...imported, photo: false }).halftone).toBe("threshold");
    expect(createImageElement(doc, imported).halftone).toBe("threshold");
  });
});
