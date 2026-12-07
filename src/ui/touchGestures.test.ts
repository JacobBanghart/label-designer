import { describe, expect, it } from "vite-plus/test";

import {
  MAX_ZOOM,
  MIN_ZOOM,
  TAP_SLOP_PX,
  distance,
  labelToScreen,
  midpoint,
  movedBeyondSlop,
  panToPin,
  pinchZoom,
  screenToLabel,
  selectionOnPress,
  touchAnchors,
  touchHandleSize,
  touchStartMode,
  TOUCH_HANDLE_MAX_PX,
  TOUCH_HANDLE_MIN_PX,
  TOUCH_HANDLE_PADDING_PX,
  TOUCH_HIT_PX,
  TOUCH_ROTATE_OFFSET_PX,
  MID_HANDLE_ROOM_PX,
  touchHitRect,
} from "./touchGestures.ts";

describe("tap versus drag", () => {
  const start = { x: 100, y: 100 };

  it("treats a finger that stays within the slop as a tap", () => {
    expect(movedBeyondSlop(start, { x: 100, y: 100 })).toBe(false);
    expect(movedBeyondSlop(start, { x: 106, y: 106 })).toBe(false);
    expect(movedBeyondSlop(start, { x: 100 + TAP_SLOP_PX, y: 100 })).toBe(false);
  });

  it("treats anything past the slop as a drag, in any direction", () => {
    expect(movedBeyondSlop(start, { x: 100 + TAP_SLOP_PX + 1, y: 100 })).toBe(true);
    expect(movedBeyondSlop(start, { x: 100, y: 100 - TAP_SLOP_PX - 1 })).toBe(true);
    expect(movedBeyondSlop(start, { x: 108, y: 108 })).toBe(true);
  });
});

describe("pinch", () => {
  it("measures distance and midpoint between two fingers", () => {
    expect(distance({ x: 0, y: 0 }, { x: 30, y: 40 })).toBe(50);
    expect(midpoint({ x: 10, y: 20 }, { x: 30, y: 60 })).toEqual({ x: 20, y: 40 });
  });

  it("scales the starting zoom by how far the fingers spread", () => {
    expect(pinchZoom(0.5, 100, 200)).toBe(1);
    expect(pinchZoom(0.5, 100, 50)).toBe(0.25);
    expect(pinchZoom(0.5, 100, 100)).toBe(0.5);
  });

  it("stays within the zoom buttons' range", () => {
    expect(pinchZoom(4, 100, 1000)).toBe(MAX_ZOOM);
    expect(pinchZoom(0.2, 100, 10)).toBe(MIN_ZOOM);
  });

  it("does not divide by zero when both fingers land on one spot", () => {
    expect(pinchZoom(0.5, 0, 80)).toBe(0.5);
  });
});

describe("keeping the pinched point under the fingers", () => {
  const stage = { width: 390, height: 400 };
  const labelSize = { width: 812, height: 1218 };

  it("round-trips: the pinned label point lands on the requested screen point", () => {
    const label = { x: 200, y: 300 };
    const screen = { x: 150, y: 220 };
    for (const scale of [0.1, 0.3, 1, 2.5]) {
      const pan = panToPin(label, screen, scale, stage, labelSize);
      const back = labelToScreen(label, scale, pan, stage, labelSize);
      expect(back.x).toBeCloseTo(screen.x, 9);
      expect(back.y).toBeCloseTo(screen.y, 9);
    }
  });

  it("agrees with screenToLabel for the offset App computes", () => {
    const scale = 0.4;
    const pan = { x: 25, y: -40 };
    const offset = {
      x: (stage.width / scale - labelSize.width) / 2 + pan.x / scale,
      y: (stage.height / scale - labelSize.height) / 2 + pan.y / scale,
    };
    const screen = { x: 120, y: 90 };
    const label = screenToLabel(screen, scale, offset);
    const pinned = panToPin(label, screen, scale, stage, labelSize);
    expect(pinned.x).toBeCloseTo(pan.x, 9);
    expect(pinned.y).toBeCloseTo(pan.y, 9);
  });

  it("pans with no zoom change when the fingers move together", () => {
    const scale = 0.4;
    const label = { x: 400, y: 600 };
    const before = panToPin(label, { x: 100, y: 100 }, scale, stage, labelSize);
    const after = panToPin(label, { x: 130, y: 80 }, scale, stage, labelSize);
    expect(after.x - before.x).toBeCloseTo(30, 9);
    expect(after.y - before.y).toBeCloseTo(-20, 9);
  });
});

describe("what a touch does when it lands", () => {
  const base = { touches: 1, onElement: false, tool: null, multiSelect: false } as const;

  it("pans on empty space, since a finger has no right button", () => {
    expect(touchStartMode(base)).toBe("pan");
  });

  it("rubber-band selects on empty space in select-multiple mode", () => {
    expect(touchStartMode({ ...base, multiSelect: true })).toBe("marquee");
  });

  it("leaves elements to Konva's tap and drag", () => {
    expect(touchStartMode({ ...base, onElement: true })).toBe("element");
  });

  it("draws with a draw tool, even starting on an element", () => {
    expect(touchStartMode({ ...base, tool: "rect", onElement: true })).toBe("draw");
    expect(touchStartMode({ ...base, tool: "freehand" })).toBe("draw");
  });

  it("pinches with two fingers, whatever else is going on", () => {
    expect(touchStartMode({ ...base, touches: 2, tool: "line", onElement: true })).toBe("pinch");
  });
});

describe("selecting by pressing an element", () => {
  it("selects just the pressed element", () => {
    expect(selectionOnPress("b", ["a"], false)).toEqual({ type: "select", id: "b" });
  });

  it("keeps a multi-selection when pressing one of its members, so it drags as a group", () => {
    expect(selectionOnPress("a", ["a", "b"], false)).toEqual({
      type: "selectMany",
      ids: ["a", "b"],
    });
  });

  it("toggles when additive", () => {
    expect(selectionOnPress("c", ["a"], true)).toEqual({ type: "toggleSelect", id: "c" });
  });
});

describe("touch resize handles", () => {
  it("shows all eight handles on a box with room for them", () => {
    expect(touchAnchors(200, 200)).toHaveLength(8);
  });

  it("drops the side handles of a short box, keeping every corner", () => {
    const anchors = touchAnchors(180, 50);
    expect(anchors).toEqual(
      expect.arrayContaining(["top-left", "top-right", "bottom-left", "bottom-right"]),
    );
    expect(anchors).toContain("top-center");
    expect(anchors).not.toContain("middle-left");
    expect(anchors).not.toContain("middle-right");
  });

  it("keeps only the corners on a small line of text", () => {
    // "$9.99" on a 2x1 fitted to a 390px phone: about 105 x 45.
    expect(touchAnchors(105, 45)).toEqual(["top-left", "top-right", "bottom-left", "bottom-right"]);
  });

  it("only puts a middle handle where its target clears both corners'", () => {
    expect(MID_HANDLE_ROOM_PX).toBeGreaterThanOrEqual(3 * TOUCH_HIT_PX);
    expect(touchAnchors(MID_HANDLE_ROOM_PX - 1, 300)).not.toContain("top-center");
    expect(touchAnchors(MID_HANDLE_ROOM_PX, 300)).toContain("top-center");
  });
});

describe("touch handle size", () => {
  it("is drawn small, at most 16px", () => {
    expect(touchHandleSize(235)).toBe(TOUCH_HANDLE_MAX_PX);
    expect(touchHandleSize(1000)).toBe(TOUCH_HANDLE_MAX_PX);
    expect(TOUCH_HANDLE_MAX_PX).toBeLessThanOrEqual(16);
  });

  it("shrinks on a small label on screen, never below 12px", () => {
    // A 2x1 fitted to a 390px phone is about 147px tall.
    expect(touchHandleSize(147)).toBeLessThanOrEqual(TOUCH_HANDLE_MAX_PX);
    expect(touchHandleSize(60)).toBe(TOUCH_HANDLE_MIN_PX);
    expect(touchHandleSize(0)).toBe(TOUCH_HANDLE_MIN_PX);
    expect(TOUCH_HANDLE_MIN_PX).toBeGreaterThanOrEqual(12);
  });

  it("keeps a fingertip's target whatever size it is drawn", () => {
    for (const size of [TOUCH_HANDLE_MIN_PX, 14, TOUCH_HANDLE_MAX_PX]) {
      const hit = touchHitRect(size);
      expect(hit.width).toBeGreaterThanOrEqual(44);
      expect(hit.height).toBeGreaterThanOrEqual(44);
      // Centred on the drawn square.
      expect(hit.x + hit.width / 2).toBe(size / 2);
      expect(hit.y + hit.height / 2).toBe(size / 2);
    }
  });

  it("keeps the rotate handle's target clear of the top-centre handle's", () => {
    expect(TOUCH_ROTATE_OFFSET_PX - 2 * TOUCH_HANDLE_PADDING_PX).toBeGreaterThanOrEqual(
      TOUCH_HIT_PX,
    );
  });

  it("reaches only a little way into the selection", () => {
    // A target's half-width past the padding: how far it covers the content.
    expect(TOUCH_HIT_PX / 2 - TOUCH_HANDLE_PADDING_PX).toBeLessThanOrEqual(12);
  });
});
