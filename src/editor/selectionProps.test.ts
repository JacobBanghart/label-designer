import { describe, expect, it } from "vite-plus/test";

import type { Element, LabelDocument } from "../core/document.ts";
import { addElement, createDocument, createShapeElement, createTextElement } from "./operations.ts";
import { patchElements, sharedProperties, sharedValue } from "./selectionProps.ts";

function build(make: (doc: LabelDocument) => Element[]): LabelDocument {
  const base = createDocument();
  return make(base).reduce(addElement, base);
}

const texts = (doc: LabelDocument) => [createTextElement(doc), createTextElement(doc)];

describe("sharedValue", () => {
  it("is the common value, or null when the items differ or there are none", () => {
    expect(sharedValue([1, 1, 1], (n) => n)).toBe(1);
    expect(sharedValue([1, 2], (n) => n)).toBeNull();
    expect(sharedValue([], (n) => n)).toBeNull();
    expect(sharedValue([false, false], (b) => b)).toBe(false);
  });
});

describe("sharedProperties", () => {
  it("offers text styling when every element is text, with mixed values as null", () => {
    const doc = build(texts);
    const [a, b] = doc.elements as [Element, Element];
    const elements = [a, { ...b, fontSizePx: 99, bold: !("bold" in b && b.bold) }] as Element[];
    const props = sharedProperties(elements);
    expect(props.text).toBeDefined();
    expect(props.text!.fontFamily).toBe("sans-serif");
    expect(props.text!.fontSizePx).toBeNull();
    expect(props.text!.bold).toBeNull();
    expect(props.text!.align).toBe("left");
    expect(props.strokeWidthPx).toBeUndefined();
    expect(props.filled).toBeUndefined();
  });

  it("offers stroke for shapes and fill only where every shape can be filled", () => {
    const doc = build((d) => [
      createShapeElement(d, "rect"),
      createShapeElement(d, "ellipse"),
      createShapeElement(d, "line"),
    ]);
    const all = sharedProperties(doc.elements);
    expect(all.strokeWidthPx).not.toBeUndefined();
    expect(all.filled).toBeUndefined();
    expect(all.text).toBeUndefined();
    const closed = sharedProperties(doc.elements.slice(0, 2));
    expect(closed.filled).toBe(false);
  });

  it("falls back to the common subset -- rotation -- for mixed kinds", () => {
    const doc = build((d) => [createTextElement(d), createShapeElement(d, "rect")]);
    const props = sharedProperties(doc.elements);
    expect(props).toEqual({ rotation: 0 });
    const turned = [doc.elements[0]!, { ...doc.elements[1]!, rotation: 90 }];
    expect(sharedProperties(turned).rotation).toBeNull();
  });
});

describe("patchElements", () => {
  it("patches only the given ids, as a new document, leaving the original alone", () => {
    const doc = build(texts);
    const [a, b] = doc.elements;
    const next = patchElements(doc, [a!.id], { bold: true });
    expect(next).not.toBe(doc);
    expect(next.elements[0]).toMatchObject({ bold: true });
    expect(next.elements[1]).toBe(b);
    expect(doc.elements[0]).toMatchObject({ bold: false });
  });

  it("never adds a property an element does not have", () => {
    const doc = build((d) => [createTextElement(d), createShapeElement(d, "line")]);
    const ids = doc.elements.map((el) => el.id);
    const next = patchElements(doc, ids, { filled: true, fontFamily: "Inter", rotation: 45 });
    expect(next.elements[0]).toMatchObject({ fontFamily: "Inter", rotation: 45 });
    expect("filled" in next.elements[0]!).toBe(false);
    expect(next.elements[1]).toMatchObject({ rotation: 45 });
    expect("filled" in next.elements[1]!).toBe(false);
    expect("fontFamily" in next.elements[1]!).toBe(false);
  });

  it("returns the same document when nothing changes", () => {
    const doc = build(texts);
    expect(
      patchElements(
        doc,
        doc.elements.map((el) => el.id),
        { rotation: 0 },
      ),
    ).toBe(doc);
  });
});
