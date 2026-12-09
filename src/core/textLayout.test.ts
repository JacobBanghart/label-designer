import { describe, expect, it } from "vite-plus/test";
import { createCanvas } from "@napi-rs/canvas";

import type { TextElement } from "./document.ts";
import { LINE_HEIGHT, MIN_FIT_FONT_PX, fittedTextHeight, layoutText } from "./textLayout.ts";

const ctx = createCanvas(1, 1).getContext("2d");

function text(overrides: Partial<TextElement>): TextElement {
  return {
    id: "t",
    kind: "text",
    x: 0,
    y: 0,
    widthPx: 500,
    heightPx: 120,
    rotation: 0,
    text: "Hello",
    fontSizePx: 60,
    fontFamily: "sans-serif",
    bold: false,
    italic: false,
    align: "left",
    verticalAlign: "top",
    ...overrides,
  };
}

const LONG = "Alexandria Montgomery-Smithson Junior";

describe("layoutText", () => {
  it("fits: no overflow, every line shown", () => {
    const layout = layoutText(ctx, text({}));
    expect(layout.overflow).toBe(false);
    expect(layout.lines.map((l) => l.text)).toEqual(["Hello"]);
    expect(layout.lineHeightPx).toBe(60 * LINE_HEIGHT);
  });

  it("a box sized to exactly N lines fits", () => {
    const layout = layoutText(ctx, text({ text: "a\nb", heightPx: 144 }));
    expect(layout.overflow).toBe(false);
  });

  it("overflow: flagged, and only lines that start inside the box are kept", () => {
    const layout = layoutText(ctx, text({ text: LONG, heightPx: 100 }));
    expect(layout.overflow).toBe(true);
    expect(layout.totalLines).toBeGreaterThan(2);
    // 72px lines in a 100px box: the second line starts inside and is cut.
    expect(layout.lines).toHaveLength(2);
  });

  it("overflowing text is anchored at the top whatever the alignment", () => {
    const top = layoutText(ctx, text({ text: LONG, heightPx: 100 }));
    const bottom = layoutText(ctx, text({ text: LONG, heightPx: 100, verticalAlign: "bottom" }));
    expect(bottom.lines[0]!.baseline).toBe(top.lines[0]!.baseline);
  });

  it("vertical alignment moves the block by the slack", () => {
    const top = layoutText(ctx, text({ heightPx: 300 }));
    const middle = layoutText(ctx, text({ heightPx: 300, verticalAlign: "middle" }));
    const bottom = layoutText(ctx, text({ heightPx: 300, verticalAlign: "bottom" }));
    expect(middle.lines[0]!.baseline - top.lines[0]!.baseline).toBeCloseTo((300 - 72) / 2);
    expect(bottom.lines[0]!.baseline - top.lines[0]!.baseline).toBeCloseTo(300 - 72);
  });

  it("the baseline centres the glyphs in the line box from the font metrics", () => {
    const layout = layoutText(ctx, text({}));
    ctx.font = layout.font;
    const m = ctx.measureText("Hg");
    const expected = 36 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
    expect(layout.lines[0]!.baseline).toBeCloseTo(expected);
  });

  it("falls back to typical metrics where the context has none", () => {
    const bare = { font: "", measureText: (s: string) => ({ width: s.length * 10 }) };
    const layout = layoutText(bare, text({}));
    expect(layout.lines[0]!.baseline).toBeCloseTo(36 + (60 * 0.91 - 60 * 0.21) / 2);
  });
});

describe("shrink to fit", () => {
  it("off (or absent, as in older documents): the element's own size", () => {
    expect(layoutText(ctx, text({ text: LONG })).fontSizePx).toBe(60);
    expect(layoutText(ctx, text({ text: LONG, shrinkToFit: false })).fontSizePx).toBe(60);
  });

  it("never grows text that already fits", () => {
    expect(layoutText(ctx, text({ shrinkToFit: true })).fontSizePx).toBe(60);
  });

  it("finds the largest whole size that fits without breaking a word", () => {
    const el = text({ text: LONG, shrinkToFit: true });
    const layout = layoutText(ctx, el);
    expect(layout.overflow).toBe(false);
    expect(layout.fontSizePx).toBeLessThan(60);
    expect(Number.isInteger(layout.fontSizePx)).toBe(true);
    // One pixel larger would not fit, or would break a word.
    const bigger = layoutText(ctx, {
      ...el,
      shrinkToFit: false,
      fontSizePx: layout.fontSizePx + 1,
    });
    const broke = bigger.lines.some((l) => !LONG.split(" ").some((w) => l.text.includes(w)));
    expect(bigger.overflow || broke).toBe(true);
  });

  it("stops at the minimum size, still flagged, when nothing fits", () => {
    const layout = layoutText(
      ctx,
      text({ text: LONG.repeat(20), heightPx: 20, shrinkToFit: true }),
    );
    expect(layout.fontSizePx).toBe(MIN_FIT_FONT_PX);
    expect(layout.overflow).toBe(true);
  });
});

describe("auto height", () => {
  it("absent (older documents): a fixed box, laid out exactly as before", () => {
    const old = text({ text: LONG, heightPx: 100 });
    const layout = layoutText(ctx, old);
    expect(layout.heightPx).toBe(100);
    expect(layout.overflow).toBe(true);
    expect(layoutText(ctx, { ...old, autoHeight: false })).toEqual(layout);
  });

  it("grows the box to hold every line, so nothing is cut off", () => {
    const layout = layoutText(ctx, text({ text: LONG, heightPx: 72, autoHeight: true }));
    expect(layout.overflow).toBe(false);
    expect(layout.lines).toHaveLength(layout.totalLines);
    expect(layout.totalLines).toBeGreaterThan(1);
    expect(layout.heightPx).toBe(Math.ceil(layout.totalLines * 60 * LINE_HEIGHT));
  });

  it("keeps a taller stored box rather than shrinking it at print time", () => {
    const layout = layoutText(ctx, text({ heightPx: 300, autoHeight: true }));
    expect(layout.heightPx).toBe(300);
  });

  it("fittedTextHeight is the wrapped text's height in whole pixels", () => {
    expect(fittedTextHeight(ctx, text({ text: "Hello", autoHeight: true }))).toBe(72);
    const long = text({ text: LONG, autoHeight: true });
    const lines = layoutText(ctx, { ...long, heightPx: 10_000 }).totalLines;
    expect(fittedTextHeight(ctx, long)).toBe(Math.ceil(lines * 72));
  });

  it("shrink to fit wins when both are set", () => {
    const layout = layoutText(
      ctx,
      text({ text: LONG, heightPx: 72, autoHeight: true, shrinkToFit: true }),
    );
    expect(layout.heightPx).toBe(72);
    expect(layout.fontSizePx).toBeLessThan(60);
  });
});
