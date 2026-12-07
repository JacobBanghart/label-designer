import { describe, expect, it } from "vite-plus/test";

import { createDocument, createShapeElement, addElement } from "../editor/operations.ts";
import { contextMenuItems, pointAnchor, selectionAnchor } from "./contextMenu.ts";
import { placeMenu } from "./menuPlacement.ts";

function threeShapes() {
  let doc = createDocument("4x6");
  for (const kind of ["rect", "ellipse", "line"] as const) {
    doc = addElement(doc, createShapeElement(doc, kind));
  }
  return doc;
}

describe("contextMenuItems", () => {
  it("offers nothing without a selection", () => {
    expect(contextMenuItems(threeShapes(), [], [])).toEqual([]);
  });

  it("offers the selection's commands, Delete last", () => {
    const doc = threeShapes();
    const items = contextMenuItems(doc, [doc.elements[1]!.id], []);
    expect(items.map((item) => item.label)).toEqual([
      "Duplicate",
      "Copy",
      "Bring forward",
      "Send back",
      "Delete",
    ]);
    expect(items.every((item) => !item.disabled)).toBe(true);
  });

  it("disables a step that would do nothing", () => {
    const doc = threeShapes();
    const ids = doc.elements.map((el) => el.id);
    const top = contextMenuItems(doc, [ids[2]!], []);
    expect(top.find((i) => i.id === "forward")!.disabled).toBe(true);
    expect(top.find((i) => i.id === "backward")!.disabled).toBe(false);
    const bottom = contextMenuItems(doc, [ids[0]!, ids[1]!], []);
    expect(bottom.find((i) => i.id === "backward")!.disabled).toBe(true);
    expect(bottom.find((i) => i.id === "forward")!.disabled).toBe(false);
  });

  it("offers Move onto label only while part of the selection is off it", () => {
    const doc = threeShapes();
    const [a, b] = doc.elements.map((el) => el.id);
    expect(contextMenuItems(doc, [a!], [b!]).some((i) => i.id === "onto-label")).toBe(false);
    expect(contextMenuItems(doc, [a!, b!], [b!]).some((i) => i.id === "onto-label")).toBe(true);
  });
});

describe("placement", () => {
  it("opens to the right of and below the pointer, clamped to the screen", () => {
    const viewport = { width: 1000, height: 800 };
    const menu = { width: 200, height: 220 };
    expect(placeMenu(pointAnchor(300, 300, 200), menu, viewport)).toMatchObject({
      left: 300,
      top: 304,
    });
    // Near the bottom-right corner: pulled left, opened upward.
    const corner = placeMenu(pointAnchor(950, 760, 200), menu, viewport);
    expect(corner.left).toBe(792);
    expect(corner.top + menu.height).toBeLessThanOrEqual(760);
  });

  it("puts a keyboard-opened menu under the middle of the selection", () => {
    const at = selectionAnchor(
      { left: 100, top: 100, right: 300, bottom: 200 },
      { originX: 10, originY: 20, scale: 0.5, offsetX: 40, offsetY: 60 },
    );
    expect(at).toEqual({ x: 10 + (200 + 40) * 0.5, y: 20 + (200 + 60) * 0.5 });
  });
});
