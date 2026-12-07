import { describe, expect, it } from "vite-plus/test";

import { rightAngle, snapToDevicePixel } from "./pixelSnap.ts";

/** Where a box-local point lands on the label, rotating about the box centre. */
function toLabel(
  el: { x: number; y: number; widthPx: number; heightPx: number; rotation: number },
  px: number,
  py: number,
) {
  const a = (el.rotation * Math.PI) / 180;
  const lx = px - el.widthPx / 2;
  const ly = py - el.heightPx / 2;
  return {
    x: el.x + el.widthPx / 2 + lx * Math.cos(a) - ly * Math.sin(a),
    y: el.y + el.heightPx / 2 + lx * Math.sin(a) + ly * Math.cos(a),
  };
}

describe("snapToDevicePixel", () => {
  it("recognises right angles, including negative and wrapped ones", () => {
    expect(rightAngle(0)).toBe(0);
    expect(rightAngle(-90)).toBe(270);
    expect(rightAngle(450)).toBe(90);
    expect(rightAngle(45)).toBeNull();
  });

  for (const rotation of [0, 90, 180, 270, -90]) {
    it(`lands on whole label pixels at ${rotation} degrees, within half a pixel`, () => {
      for (const [w, h] of [
        [501, 150],
        [350, 151],
        [100, 100],
      ] as const) {
        const el = { x: 10, y: 20, widthPx: w, heightPx: h, rotation };
        const snapped = snapToDevicePixel(el, 19.5, 0.5);
        const at = toLabel(el, snapped.x, snapped.y);
        expect(Math.abs(at.x - Math.round(at.x))).toBeLessThan(1e-9);
        expect(Math.abs(at.y - Math.round(at.y))).toBeLessThan(1e-9);
        expect(Math.abs(snapped.x - 19.5)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(snapped.y - 0.5)).toBeLessThanOrEqual(0.5);
      }
    });
  }

  it("leaves other angles alone: they cannot be crisp anyway", () => {
    expect(
      snapToDevicePixel({ x: 0, y: 0, widthPx: 11, heightPx: 7, rotation: 30 }, 1.5, 2.5),
    ).toEqual({
      x: 1.5,
      y: 2.5,
    });
  });
});
