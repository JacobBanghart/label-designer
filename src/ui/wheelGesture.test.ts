import { describe, expect, it } from "vite-plus/test";

import { WHEEL_SESSION_MS, wheelMode, wheelPan, wheelZoom } from "./wheelGesture.ts";

describe("wheelMode", () => {
  const base = { zoomKey: false, overSelectedText: false, now: 1000, last: null };

  it("zooms with Ctrl/Cmd held, or a pinch, even over selected text", () => {
    expect(wheelMode({ ...base, zoomKey: true })).toBe("zoom");
    expect(wheelMode({ ...base, zoomKey: true, overSelectedText: true })).toBe("zoom");
  });

  it("pans by default and resizes type over the selected text", () => {
    expect(wheelMode(base)).toBe("pan");
    expect(wheelMode({ ...base, overSelectedText: true })).toBe("resizeText");
  });

  it("keeps panning when the pan carries selected text under the pointer", () => {
    const last = { mode: "pan" as const, at: 1000 };
    expect(wheelMode({ ...base, overSelectedText: true, now: 1100, last })).toBe("pan");
  });

  it("keeps resizing when the growing text slides out from under the pointer", () => {
    const last = { mode: "resizeText" as const, at: 1000 };
    expect(wheelMode({ ...base, now: 1100, last })).toBe("resizeText");
  });

  it("starts afresh once the wheel has rested", () => {
    const last = { mode: "pan" as const, at: 1000 };
    const later = 1000 + WHEEL_SESSION_MS + 1;
    expect(wheelMode({ ...base, overSelectedText: true, now: later, last })).toBe("resizeText");
  });

  it("does not let a pinch latch a following plain scroll into zooming", () => {
    const last = { mode: "zoom" as const, at: 1000 };
    expect(wheelMode({ ...base, now: 1050, last })).toBe("pan");
  });
});

describe("wheelPan", () => {
  it("moves the view against the scroll, like dragging the content", () => {
    expect(wheelPan({ deltaX: 10, deltaY: -20, deltaMode: 0, shiftKey: false })).toEqual({
      dx: -10,
      dy: 20,
    });
  });

  it("turns Shift + a vertical wheel into a sideways pan", () => {
    expect(wheelPan({ deltaX: 0, deltaY: 30, deltaMode: 0, shiftKey: true })).toEqual({
      dx: -30,
      dy: 0,
    });
  });

  it("converts line deltas to pixels", () => {
    expect(wheelPan({ deltaX: 0, deltaY: 3, deltaMode: 1, shiftKey: false })).toEqual({
      dx: -0,
      dy: -48,
    });
  });
});

describe("wheelZoom", () => {
  it("zooms in on a scroll up and out on a scroll down", () => {
    expect(wheelZoom(1, { deltaY: -10, deltaMode: 0 })).toBeGreaterThan(1);
    expect(wheelZoom(1, { deltaY: 10, deltaMode: 0 })).toBeLessThan(1);
  });

  it("caps a mouse-wheel notch to a moderate step", () => {
    const step = wheelZoom(1, { deltaY: -120, deltaMode: 0 });
    expect(step).toBeGreaterThan(1.2);
    expect(step).toBeLessThan(1.35);
  });

  it("is symmetric, so in then out returns to the start", () => {
    const zoomedIn = wheelZoom(0.6, { deltaY: -8, deltaMode: 0 });
    expect(wheelZoom(zoomedIn, { deltaY: 8, deltaMode: 0 })).toBeCloseTo(0.6);
  });
});
