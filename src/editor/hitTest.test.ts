import { describe, expect, it } from "vite-plus/test";

import { containsPoint, elementAt, topmostAt } from "./hitTest.ts";
import { createDocument, createShapeElement, createTextElement } from "./operations.ts";

const doc = createDocument();
const text = { ...createTextElement(doc, "Hi"), x: 100, y: 100, widthPx: 200, heightPx: 40 };

describe("containsPoint", () => {
  it("tests the unrotated box, edges included", () => {
    expect(containsPoint(text, 100, 100)).toBe(true);
    expect(containsPoint(text, 300, 140)).toBe(true);
    expect(containsPoint(text, 200, 145)).toBe(false);
  });

  it("follows rotation about the centre", () => {
    const upright = { ...text, rotation: 90 };
    // Centre (200, 120); turned 90 degrees the box spans y 20..220, x 180..220.
    expect(containsPoint(upright, 200, 30)).toBe(true);
    expect(containsPoint(upright, 110, 120)).toBe(false);
  });
});

describe("elementAt", () => {
  it("finds the topmost element at a point", () => {
    const above = { ...text, id: "above" };
    expect(elementAt([text, above], 150, 110)?.id).toBe("above");
  });

  it("looks through shapes, which are not box-wide click targets", () => {
    const frame = { ...createShapeElement(doc, "rect"), x: 0, y: 0, widthPx: 800, heightPx: 800 };
    expect(elementAt([text, frame], 150, 110)?.id).toBe(text.id);
  });

  it("returns null over empty label", () => {
    expect(elementAt([text], 10, 10)).toBeNull();
  });
});

describe("topmostAt", () => {
  it("finds shapes too, topmost first, inside an outlined box", () => {
    const doc = createDocument("4x6");
    const rect = { ...createShapeElement(doc, "rect"), id: "r", x: 0, y: 0 };
    const over = { ...createShapeElement(doc, "ellipse"), id: "e", x: 50, y: 20 };
    expect(topmostAt([rect, over], 10, 10)?.id).toBe("r");
    expect(topmostAt([rect, over], 60, 30)?.id).toBe("e");
    expect(topmostAt([rect, over], 700, 700)).toBeNull();
  });
});
