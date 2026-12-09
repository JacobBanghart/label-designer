/**
 * Changing the stock: custom sizes, presets reached by typing their size, and
 * retargeting a design at a printer of another resolution.
 */

import { describe, expect, it } from "vite-plus/test";
import { createCanvas } from "@napi-rs/canvas";

import {
  isBarcodeElement,
  isPolylineElement,
  type Element,
  type LabelDocument,
} from "../core/document.ts";
import { layoutBarcode } from "../core/barcode/index.ts";
import type { CanvasFactory, CanvasLike } from "../core/canvas.ts";
import { sampleOrderLabel } from "../core/fixtures/index.ts";
import { documentGeometry } from "../core/label.ts";
import { getPixel } from "../core/raster.ts";
import { rasterizeDocument } from "../raster/index.ts";
import { outOfBoundsIds } from "./bounds.ts";
import {
  addElement,
  createBarcodeElement,
  createBlankLike,
  createDocument,
  createShapeElement,
  createTextElement,
  documentDpi,
  SHEET_DPI,
  setCustomLabelSize,
  setDocumentDpi,
  setLabelSize,
  setOrientation,
} from "./operations.ts";
import { createAlignmentDoc } from "./testPattern.ts";
import { createHistory } from "./history.ts";
import { editorReducer, type EditorState } from "./store.ts";
import { applyTemplate, TEMPLATES } from "./templates.ts";

const nodeCanvas: CanvasFactory = (width, height) =>
  createCanvas(width, height) as unknown as CanvasLike;

function populated(): LabelDocument {
  let doc = createDocument("4x6");
  doc = addElement(doc, createTextElement(doc, "Hello"));
  doc = addElement(doc, createShapeElement(doc, "rect"));
  doc = addElement(doc, createShapeElement(doc, "arrow"));
  doc = addElement(doc, createBarcodeElement(doc, "code128"));
  return doc;
}

describe("setDocumentDpi", () => {
  it("keeps every element's physical position and size", () => {
    const doc = populated();
    const at300 = setDocumentDpi(doc, 300);

    expect(at300.dpi).toBe(300);
    expect(documentGeometry(at300)).toMatchObject({ widthPx: 1200, heightPx: 1800 });
    for (const [index, before] of doc.elements.entries()) {
      const after = at300.elements[index]!;
      for (const key of ["x", "y", "widthPx", "heightPx"] as const) {
        // Same inches, to within one 300 DPI dot.
        expect(Math.abs(after[key] / 300 - before[key] / 203)).toBeLessThanOrEqual(1 / 300);
      }
    }
  });

  it("scales thicknesses and type with the geometry", () => {
    const doc = populated();
    const at300 = setDocumentDpi(doc, 300);
    const ratio = 300 / 203;
    const find = <K extends string>(d: LabelDocument, kind: K) =>
      d.elements.find((el) => el.kind === kind) as Extract<Element, { kind: K }>;

    expect(find(at300, "text").fontSizePx).toBe(Math.round(find(doc, "text").fontSizePx * ratio));
    expect(find(at300, "rect").strokeWidthPx).toBe(
      Math.round(find(doc, "rect").strokeWidthPx * ratio),
    );
    const before = doc.elements.find(isPolylineElement)!;
    const after = at300.elements.find(isPolylineElement)!;
    expect(after.arrowHeadPx).toBe(Math.round(before.arrowHeadPx * ratio));
    // Normalised paths are resolution-independent.
    expect(after.points).toEqual(before.points);
  });

  it("keeps image sources untouched: they re-render at the new resolution", () => {
    const doc: LabelDocument = {
      ...createDocument("2x1"),
      elements: [
        {
          id: "img",
          kind: "image",
          x: 10,
          y: 10,
          widthPx: 100,
          heightPx: 50,
          rotation: 0,
          src: "data:image/png;base64,AAAA",
          halftone: "dither",
          threshold: 128,
          invert: false,
        },
      ],
    };
    const image = setDocumentDpi(doc, 300).elements[0]!;
    expect(image).toMatchObject({ src: "data:image/png;base64,AAAA", widthPx: 148, heightPx: 74 });
  });

  it("round-trips 203 -> 300 -> 203 to within a dot, and never mutates", () => {
    const doc = populated();
    const frozen = JSON.stringify(doc);
    const back = setDocumentDpi(setDocumentDpi(doc, 300), 203);
    expect(JSON.stringify(doc)).toBe(frozen);
    for (const [index, before] of doc.elements.entries()) {
      const after = back.elements[index]!;
      for (const key of ["x", "y", "widthPx", "heightPx"] as const) {
        expect(Math.abs(after[key] - before[key])).toBeLessThanOrEqual(1);
      }
    }
  });

  it("is a no-op at the same DPI", () => {
    const doc = populated();
    expect(setDocumentDpi(doc, 203)).toBe(doc);
  });

  it("keeps a converted design on the label, and its barcode scannable", async () => {
    const doc = setDocumentDpi(sampleOrderLabel(), 300);
    expect(outOfBoundsIds(doc)).toEqual([]);
    const raster = await rasterizeDocument(doc, { createCanvas: nodeCanvas });
    expect([raster.widthPx, raster.heightPx, raster.dpi]).toEqual([1200, 1800, 300]);

    const withCode = setDocumentDpi(populated(), 300);
    const code = withCode.elements.find(isBarcodeElement)!;
    const result = layoutBarcode(code, code);
    expect(result.ok).toBe(true);
  });
});

describe("custom sizes", () => {
  it("resizes to a custom stock, scaling the layout like a preset change", () => {
    const doc = populated();
    // 3 x 2 in, entered as it appears on screen (portrait).
    const next = setCustomLabelSize(doc, { shape: "rect", widthIn: 3.5, heightIn: 2 });
    expect(next.sizeId).toBe("custom");
    expect(next.customSize).toEqual({ shape: "rect", widthIn: 3.5, heightIn: 2 });
    expect(documentGeometry(next)).toMatchObject({ widthPx: 711, heightPx: 406 });
    expect(outOfBoundsIds(next)).toEqual([]);
  });

  it("stores the stock the way it runs when the label is turned wide", () => {
    const wide = setOrientation(createDocument("4x6"), "landscape");
    const next = setCustomLabelSize(wide, { shape: "rect", widthIn: 5, heightIn: 3 });
    expect(next.orientation).toBe("landscape");
    expect(next.customSize).toEqual({ shape: "rect", widthIn: 3, heightIn: 5 });
    expect(documentGeometry(next)).toMatchObject({ widthIn: 5, heightIn: 3 });
  });

  it("turns with the Wide/Tall toggle like any preset", () => {
    const doc = setCustomLabelSize(populated(), { shape: "rect", widthIn: 3, heightIn: 1.5 });
    const turned = setOrientation(doc, "landscape");
    expect(documentGeometry(turned)).toMatchObject({ widthIn: 1.5, heightIn: 3 });
    expect(turned.customSize).toEqual(doc.customSize);
    // Back where it started, give or take the half-dot rounding of a turn.
    const back = setOrientation(turned, "portrait");
    for (const [index, el] of back.elements.entries()) {
      const start = doc.elements[index]!;
      expect(el.rotation).toBe(start.rotation);
      expect(Math.abs(el.x - start.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(el.y - start.y)).toBeLessThanOrEqual(1);
    }
  });

  it("names a size that is really a preset by that preset, and drops customSize", () => {
    const custom = setCustomLabelSize(createDocument("4x6"), {
      shape: "rect",
      widthIn: 3,
      heightIn: 1.5,
    });
    const preset = setCustomLabelSize(custom, { shape: "rect", widthIn: 2, heightIn: 1 });
    expect(preset.sizeId).toBe("2x1");
    expect("customSize" in preset).toBe(false);

    const back = setLabelSize(custom, "4x4");
    expect(back.sizeId).toBe("4x4");
    expect("customSize" in back).toBe(false);
  });

  it("does nothing when the size has not changed", () => {
    const doc = setCustomLabelSize(populated(), { shape: "rect", widthIn: 3, heightIn: 1.5 });
    expect(setCustomLabelSize(doc, { shape: "rect", widthIn: 3, heightIn: 1.5 })).toBe(doc);
  });

  it("clips a rounded custom stock's corners on print", async () => {
    const doc = setCustomLabelSize(createDocument("4x6"), {
      shape: "rect",
      widthIn: 2,
      heightIn: 1,
      cornerRadiusIn: 0.2,
    });
    const geometry = documentGeometry(doc);
    const flood: LabelDocument = {
      ...doc,
      elements: [
        {
          id: "fill",
          kind: "rect",
          x: 0,
          y: 0,
          widthPx: geometry.widthPx,
          heightPx: geometry.heightPx,
          rotation: 0,
          strokeWidthPx: 0,
          filled: true,
          cornerRadiusPx: 0,
        },
      ],
    };
    const raster = await rasterizeDocument(flood, { createCanvas: nodeCanvas });
    expect(getPixel(raster, 1, 1)).toBe(false);
    expect(getPixel(raster, raster.widthPx - 2, raster.heightPx - 2)).toBe(false);
    expect(getPixel(raster, raster.widthPx >> 1, 1)).toBe(true);
    expect(getPixel(raster, 1, raster.heightPx >> 1)).toBe(true);
    // An element in the cut-away corner is flagged as clipped.
    expect(outOfBoundsIds(flood)).toEqual(["fill"]);
  });
});

describe("new labels and diagnostics follow the open label's stock", () => {
  const custom = setDocumentDpi(
    setCustomLabelSize(createDocument("4x6"), { shape: "rect", widthIn: 2.5, heightIn: 1.2 }),
    300,
  );

  it("createBlankLike copies size, orientation and DPI, not content", () => {
    const blank = createBlankLike(custom);
    expect(blank).toMatchObject({
      sizeId: "custom",
      customSize: custom.customSize,
      orientation: custom.orientation,
      dpi: 300,
      elements: [],
    });
    expect(blank.id).not.toBe(custom.id);
    expect("customSize" in createBlankLike(createDocument("2x1"))).toBe(false);
  });

  it("the alignment label is drawn for the same stock and DPI", () => {
    const alignment = createAlignmentDoc(custom);
    expect(documentGeometry(alignment)).toEqual(documentGeometry(custom));
    expect(outOfBoundsIds(alignment)).toEqual([]);
  });

  it("a template opened on a 300 DPI label is converted, not left at 203", () => {
    const applied = applyTemplate(setDocumentDpi(createDocument(), 300), TEMPLATES[0]!);
    expect(applied.dpi).toBe(300);
    expect(outOfBoundsIds(applied)).toEqual([]);
    for (const el of applied.elements.filter(isBarcodeElement)) {
      expect(layoutBarcode(el, el).ok).toBe(true);
    }
  });
});

describe("store", () => {
  it("applies a custom size as one undo step, at the label's own DPI", () => {
    let state: EditorState = { history: createHistory(populated()), selectedIds: [] };
    state = editorReducer(state, {
      type: "setStock",
      size: { shape: "rect", widthIn: 3, heightIn: 2 },
    });
    const doc = state.history.present;
    // 3 x 2 is a preset, so it is named as one.
    expect(doc).toMatchObject({ sizeId: "3x2", orientation: "portrait", dpi: 203 });
    expect(documentGeometry(doc)).toMatchObject({ widthPx: 609, heightPx: 406 });
    state = editorReducer(state, { type: "undo" });
    expect(state.history.present).toMatchObject({ sizeId: "4x6", dpi: 203 });
  });

  it("follows the printer's DPI through the whole undo history", () => {
    let state: EditorState = { history: createHistory(populated()), selectedIds: [] };
    state = editorReducer(state, { type: "setSize", sizeId: "3x2" });
    state = editorReducer(state, { type: "setSize", sizeId: "2x1" });
    state = editorReducer(state, { type: "undo" });
    state = editorReducer(state, { type: "setDpi", dpi: 300 });
    expect(state.history.present).toMatchObject({ sizeId: "3x2", dpi: 300 });
    expect(documentGeometry(state.history.present)).toMatchObject({ widthPx: 900 });
    // Neither undo nor redo brings back a 203 DPI snapshot.
    expect(editorReducer(state, { type: "undo" }).history.present.dpi).toBe(300);
    expect(editorReducer(state, { type: "redo" }).history.present).toMatchObject({
      sizeId: "2x1",
      dpi: 300,
    });
    // Already there: nothing changes, not even the state object.
    expect(editorReducer(state, { type: "setDpi", dpi: 300 })).toBe(state);
  });
});

describe("sheet stock prints at 300 DPI", () => {
  it("converts the label once, keeping its physical size", () => {
    const doc = setLabelSize(populated(), "2x1");
    const sheet = setLabelSize(doc, "avery-5160");
    expect(sheet.dpi).toBe(SHEET_DPI);
    // 2" x 1" scaled into Avery 5160's 2-5/8" x 1" keeps its scale (1:1), so
    // each element is the same size in inches as before, now in 300 DPI dots.
    const before = doc.elements[0]!;
    const after = sheet.elements[0]!;
    expect(after.widthPx / 300).toBeCloseTo(before.widthPx / 203, 2);
    expect(after.heightPx / 300).toBeCloseTo(before.heightPx / 203, 2);
  });

  it("says where each document belongs: sheets at 300, rolls at the printer's DPI", () => {
    expect(documentDpi({ sizeId: "avery-l7160" }, 203)).toBe(300);
    expect(documentDpi({ sizeId: "4x6" }, 203)).toBe(203);
    expect(documentDpi({ sizeId: "brother-dk1201" }, 300)).toBe(300);
  });

  it("keeps sheet snapshots at 300 while the rest of history follows the printer", () => {
    let state: EditorState = { history: createHistory(populated()), selectedIds: [] };
    state = editorReducer(state, { type: "setSize", sizeId: "avery-5163" });
    expect(state.history.present).toMatchObject({ sizeId: "avery-5163", dpi: 300 });
    // The printer is 203 DPI: the sheet stays at 300, the roll label behind it at 203.
    expect(editorReducer(state, { type: "setDpi", dpi: 203 })).toBe(state);
    const undone = editorReducer(state, { type: "undo" });
    expect(undone.history.present).toMatchObject({ sizeId: "4x6", dpi: 203 });
    // Back to a roll: the stock change leaves it at 300, and following the
    // printer (as App does on every change) brings it back to 203.
    let back = editorReducer(state, { type: "setSize", sizeId: "4x6" });
    expect(back.history.present.dpi).toBe(300);
    back = editorReducer(back, { type: "setDpi", dpi: 203 });
    expect(back.history.present).toMatchObject({ sizeId: "4x6", dpi: 203 });
    expect(back.history.past.at(-1)).toMatchObject({ sizeId: "avery-5163", dpi: 300 });
  });
});
