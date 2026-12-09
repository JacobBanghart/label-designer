import { describe, expect, it } from "vite-plus/test";

import type { Element, ImageElement, LabelDocument } from "../core/document.ts";
import { documentGeometry } from "../core/label.ts";
import type { TextMeasureContext } from "../core/textLayout.ts";
import {
  addElement,
  createBarcodeElement,
  createDocument,
  createTextElement,
} from "./operations.ts";
import { labelProblems } from "./labelProblems.ts";

/** Every character 10 px wide: deterministic overflow without a canvas. */
const measure: TextMeasureContext = { font: "", measureText: (s) => ({ width: s.length * 10 }) };

function label(...patches: Partial<Element>[]): { doc: LabelDocument; ids: string[] } {
  let doc = createDocument("2x1", "landscape");
  const ids: string[] = [];
  for (const patch of patches) {
    const base =
      patch.kind === "barcode"
        ? createBarcodeElement(doc, "ean13")
        : // A fixed box, as text was before auto height: these tests overflow it.
          { ...createTextElement(doc, "Hi"), autoHeight: false };
    const el = { ...base, ...patch, id: `e${ids.length}` } as Element;
    doc = addElement(doc, el);
    ids.push(el.id);
  }
  return { doc, ids };
}

describe("labelProblems", () => {
  it("new text grows to fit, so a long line is not a problem", () => {
    const long = "A very long line of text that cannot fit";
    const { doc } = label({
      text: long,
      widthPx: 100,
      heightPx: 20,
      fontSizePx: 18,
      autoHeight: true,
    });
    expect(labelProblems(doc, { measure })).toEqual([]);
  });

  it("finds nothing wrong with a plain label", () => {
    expect(labelProblems(label({}).doc, { measure })).toEqual([]);
  });

  it("blocks on a barcode that won't encode, with no fix but Select", () => {
    const { doc, ids } = label({ kind: "barcode", value: "12" });
    const [problem] = labelProblems(doc, { measure });
    expect(problem).toMatchObject({ kind: "barcode", ids, blocking: true, fix: null });
    expect(problem!.message).toMatch(/^Barcode “12” won’t print: /);
  });

  it("offers Move onto label for elements past the edge, grouped", () => {
    const { doc } = label({});
    const width = documentGeometry(doc).widthPx;
    const off = label({ x: width - 5 }, { x: width + 50 });
    const problems = labelProblems(off.doc, { measure });
    expect(problems).toEqual([
      {
        kind: "off-label",
        ids: off.ids,
        message: "2 elements extend past the label and will be cut off.",
        blocking: false,
        fix: { kind: "clamp", label: "Move onto label" },
      },
    ]);
  });

  it("offers Shrink to fit for text that doesn't fit, unless it already shrinks", () => {
    const long = "A very long line of text that cannot fit";
    const { doc, ids } = label({ text: long, widthPx: 100, heightPx: 20, fontSizePx: 18 });
    expect(labelProblems(doc, { measure })).toMatchObject([
      {
        kind: "overflow",
        ids,
        fix: { kind: "shrink" },
        message: expect.stringMatching(/^Text “A very/),
      },
    ]);
    const shrinking = label({ text: long, widthPx: 100, heightPx: 20, shrinkToFit: true });
    expect(labelProblems(shrinking.doc, { measure })).toMatchObject([{ fix: null }]);
    // Not measured, not checked.
    expect(labelProblems(doc)).toEqual([]);
  });

  it("offers Use Photo for an image that loses its ink, unless it is already Photo", () => {
    const image = (halftone: ImageElement["halftone"]) =>
      ({
        kind: "image",
        src: "data:,",
        halftone,
        threshold: 128,
        invert: false,
      }) as Partial<Element>;
    const plain = label(image("threshold"));
    const inkLossIds = new Set(plain.ids);
    expect(labelProblems(plain.doc, { inkLossIds })).toMatchObject([
      { kind: "ink", fix: { kind: "dither", label: "Use Photo" } },
    ]);
    const dithered = label(image("dither"));
    expect(labelProblems(dithered.doc, { inkLossIds: new Set(dithered.ids) })).toMatchObject([
      { kind: "ink", fix: null },
    ]);
  });

  it("leaves barcodes and bound text to a merge run's own per-record list", () => {
    const { doc } = label(
      { kind: "barcode", value: "12", binding: "upc" },
      { text: "x".repeat(60), widthPx: 100, heightPx: 20, binding: "name" },
    );
    expect(labelProblems(doc, { measure, merging: true })).toEqual([]);
    expect(labelProblems(doc, { measure }).map((p) => p.kind)).toEqual(["barcode", "overflow"]);
  });

  it("lists blocking problems first", () => {
    const { doc } = label(
      { text: "x".repeat(60), widthPx: 100, heightPx: 20 },
      { kind: "barcode", value: "1" },
    );
    expect(labelProblems(doc, { measure }).map((p) => p.kind)).toEqual(["barcode", "overflow"]);
  });
});

describe("labelProblems, grouped", () => {
  it("folds several texts that don't fit into one line with one fix for all", () => {
    const long = { text: "x".repeat(60), widthPx: 100, heightPx: 20 };
    const { doc, ids } = label(long, long, long, { ...long, shrinkToFit: true });
    const problems = labelProblems(doc, { measure });
    expect(problems).toEqual([
      {
        kind: "overflow",
        ids: ids.slice(0, 3),
        message: "3 texts don’t fit their boxes and will be cut off.",
        blocking: false,
        fix: { kind: "shrink", label: "Shrink to fit" },
      },
      expect.objectContaining({ ids: [ids[3]], fix: null }),
    ]);
  });
});

describe("labelProblems, unprintable bands", () => {
  it("says content in a band sits where the printer can't print, not off the label", () => {
    // DK-1202 at 300 DPI: 18-dot strips down the sides, 35-dot ends.
    const base = { ...createDocument("brother-dk1202"), dpi: 300 };
    const inStrip = { ...createTextElement(base, "Edge"), id: "strip", x: 4, y: 200 };
    const offLabel = { ...createTextElement(base, "Gone"), id: "off", x: -80, y: 400 };
    let doc = addElement(base, inStrip);
    let problems = labelProblems(doc);
    expect(problems).toEqual([
      {
        kind: "unprintable",
        ids: ["strip"],
        message: "Text “Edge” sits where the printer can’t print and will be cut off.",
        blocking: false,
        fix: { kind: "clamp", label: "Move onto label" },
      },
    ]);
    doc = addElement(doc, offLabel);
    problems = labelProblems(doc);
    expect(problems.map((p) => [p.kind, p.ids])).toEqual([
      ["off-label", ["off"]],
      ["unprintable", ["strip"]],
    ]);
    expect(problems[0]!.message).toBe("Text “Gone” extends past the label and will be cut off.");
  });
});
