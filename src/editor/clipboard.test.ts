import { describe, expect, it } from "vite-plus/test";

import type { LabelDocument } from "../core/document.ts";
import {
  getClipboard,
  parseClip,
  PASTE_OFFSET_PX,
  placePaste,
  serializeClip,
  setClipboard,
} from "./clipboard.ts";
import { createDocument, createShapeElement, createTextElement } from "./operations.ts";

const base = createDocument();
const text = createTextElement(base, "Hello");
const rect = createShapeElement(base, "rect");
const doc: LabelDocument = { ...base, elements: [text, rect] };

describe("clipboard text", () => {
  it("round-trips elements", () => {
    expect(parseClip(serializeClip([text, rect]))).toEqual([text, rect]);
  });

  it("rejects anything that is not ours", () => {
    expect(parseClip("hello")).toBeNull();
    expect(parseClip("{}")).toBeNull();
    expect(parseClip(JSON.stringify({ elements: [text] }))).toBeNull();
    expect(parseClip(JSON.stringify([text]))).toBeNull();
  });

  it("rejects malformed or unknown elements", () => {
    const tag = JSON.parse(serializeClip([text])) as { type: string };
    const wrap = (elements: unknown[]) => JSON.stringify({ ...tag, elements });
    expect(parseClip(wrap([{ ...text, x: "1" }]))).toBeNull();
    expect(parseClip(wrap([{ ...text, kind: "script" }]))).toBeNull();
    expect(parseClip(wrap([{ ...text, widthPx: Infinity }]))).toBeNull();
    expect(parseClip(wrap([]))).toBeNull();
  });

  it("migrates older text elements", () => {
    const { verticalAlign: _drop, ...old } = text;
    void _drop;
    const tag = JSON.parse(serializeClip([text])) as object;
    const parsed = parseClip(JSON.stringify({ ...tag, elements: [old] }));
    expect(parsed?.[0]).toMatchObject({ kind: "text", verticalAlign: "top" });
  });
});

describe("in-app clipboard", () => {
  it("holds the last copy, and treats an empty copy as nothing", () => {
    setClipboard([text]);
    expect(getClipboard()).toEqual([text]);
    setClipboard([]);
    expect(getClipboard()).toBeNull();
  });
});

describe("placePaste", () => {
  it("gives every copy a fresh id", () => {
    const pasted = placePaste(doc, [text, rect]);
    expect(pasted.map((el) => el.id)).not.toContain(text.id);
    expect(new Set(pasted.map((el) => el.id)).size).toBe(2);
  });

  it("offsets a paste onto its own original", () => {
    const [copy] = placePaste(doc, [text]);
    expect(copy).toMatchObject({ x: text.x + PASTE_OFFSET_PX, y: text.y + PASTE_OFFSET_PX });
  });

  it("steps further for each paste already in the way", () => {
    const first = placePaste(doc, [text]);
    const withFirst = { ...doc, elements: [...doc.elements, ...first] };
    const [second] = placePaste(withFirst, [text]);
    expect(second!.x).toBe(text.x + 2 * PASTE_OFFSET_PX);
  });

  it("keeps the original position in a label where it is free", () => {
    const [copy] = placePaste(createDocument(), [text]);
    expect(copy).toMatchObject({ x: text.x, y: text.y });
  });

  it("does not mutate its inputs", () => {
    const before = JSON.stringify(text);
    placePaste(doc, [text]);
    expect(JSON.stringify(text)).toBe(before);
  });
});
