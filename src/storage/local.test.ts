import { describe, expect, it } from "vite-plus/test";

import { SCHEMA_VERSION } from "../core/document.ts";
import { importJson, parseLabelFile } from "./local.ts";

const design = {
  schemaVersion: SCHEMA_VERSION,
  id: "doc-1",
  name: "Shipping",
  sizeId: "4x6",
  orientation: "portrait",
  dpi: 203,
  elements: [{ id: "r", kind: "rect", x: 0, y: 0, widthPx: 10, heightPx: 10, rotation: 0 }],
};

function reason(text: string): string {
  const result = parseLabelFile(text);
  if (result.ok) throw new Error("expected a refusal");
  return result.reason;
}

/*
 * A failed import used to say only "not a valid label design", which did not
 * tell a wrong file from a damaged one or one from a newer version.
 */
describe("parseLabelFile", () => {
  it("accepts a design", () => {
    const result = parseLabelFile(JSON.stringify(design));
    expect(result.ok && result.doc.name).toBe("Shipping");
  });

  it("says when the file is not JSON at all", () => {
    expect(reason("%PDF-1.7 ...")).toMatch(/not a JSON file/);
  });

  it("says when it is JSON of the wrong shape", () => {
    expect(reason("[1, 2]")).toMatch(/not a label design/);
    expect(reason('"hello"')).toMatch(/not a label design/);
    expect(reason('{"name": "x"}')).toMatch(/no "elements" list/);
  });

  it("says when a newer version wrote it, and what to do", () => {
    const text = JSON.stringify({ ...design, schemaVersion: SCHEMA_VERSION + 1 });
    expect(reason(text)).toMatch(/newer version.*Reload/);
  });

  it("refuses an unknown label size by name rather than resizing it", () => {
    const text = JSON.stringify({ ...design, sizeId: "3x9" });
    expect(reason(text)).toMatch(/label size this version does not know \("3x9"\)/);
  });

  it("names the element it cannot draw", () => {
    const text = JSON.stringify({ ...design, elements: [...design.elements, { kind: "star" }] });
    expect(reason(text)).toMatch(/element 2 of 2 .*\(kind "star"\)/);
  });

  it("gives a design without an id a fresh one instead of refusing it", () => {
    const { id: _id, ...noId } = design;
    const result = parseLabelFile(JSON.stringify(noId));
    expect(result.ok && result.doc.id).toMatch(/^doc-/);
  });

  it("keeps importJson's null-on-failure shape", () => {
    expect(importJson("nope")).toBeNull();
    expect(importJson(JSON.stringify(design))?.id).toBe("doc-1");
  });
});

/*
 * Text boxes became auto-height by default. A saved one-line box with more
 * text than fits must still load as the fixed box it was, so it prints exactly
 * as before: cut off, with the warning, not suddenly taller.
 */
describe("text saved before auto height", () => {
  it("loads as a fixed box: no autoHeight is added", () => {
    const text = {
      id: "t",
      kind: "text",
      x: 0,
      y: 0,
      widthPx: 300,
      heightPx: 72,
      rotation: 0,
      text: "123 Long Street Name, Springfield, IL 62704",
      fontSizePx: 60,
      fontFamily: "sans-serif",
      bold: false,
      italic: false,
      align: "left",
      verticalAlign: "top",
    };
    const result = parseLabelFile(JSON.stringify({ ...design, elements: [text] }));
    expect(result.ok && result.doc.elements[0]).toEqual(text);
  });
});
