import { describe, expect, it } from "vite-plus/test";
import { createCanvas } from "@napi-rs/canvas";

import { SCHEMA_VERSION, type LabelDocument, type TextElement } from "./document.ts";
import { datasetWarnings, validateDataset, type Dataset } from "./merge.ts";

const measure = createCanvas(1, 1).getContext("2d");

const name: TextElement = {
  id: "name",
  kind: "text",
  x: 0,
  y: 0,
  widthPx: 400,
  heightPx: 72,
  rotation: 0,
  text: "Name",
  fontSizePx: 60,
  fontFamily: "sans-serif",
  bold: false,
  italic: false,
  align: "left",
  verticalAlign: "top",
  binding: "name",
};

const doc: LabelDocument = {
  schemaVersion: SCHEMA_VERSION,
  id: "badge",
  name: "badge",
  sizeId: "4x6",
  orientation: "landscape",
  dpi: 203,
  elements: [name],
};

const dataset: Dataset = {
  names: ["name"],
  records: [
    { name: "Ada" },
    { name: "" },
    { name: "Alexandria Montgomery-Smithson Junior" },
    { name: "   " },
    { other: "no name column" },
  ],
};

describe("datasetWarnings", () => {
  it("warns on empty fields and text that will be cut off, by row", () => {
    const warnings = datasetWarnings(doc, dataset, measure);
    expect(warnings.map((w) => [w.row, w.message])).toEqual([
      [1, "“name” is empty"],
      [2, "“name” doesn’t fit its box and will be cut off"],
      [3, "“name” is empty"],
    ]);
  });

  it("never blocks: validateDataset still reports nothing for these rows", () => {
    expect(validateDataset(doc, dataset)).toEqual([]);
  });

  it("checks only empty fields when it cannot measure", () => {
    expect(datasetWarnings(doc, dataset).map((w) => w.row)).toEqual([1, 3]);
  });

  it("respects shrink to fit: text that shrinks to fit is not a warning", () => {
    const shrinking = { ...doc, elements: [{ ...name, shrinkToFit: true }] };
    expect(datasetWarnings(shrinking, dataset, measure).map((w) => w.row)).toEqual([1, 3]);
  });

  it("auto height: a long record grows the box instead of being cut off", () => {
    const growing = { ...doc, elements: [{ ...name, autoHeight: true }] };
    expect(datasetWarnings(growing, dataset, measure).map((w) => w.row)).toEqual([1, 3]);
  });

  it("auto height: warns when a record grows the box off the bottom of the label", () => {
    // 812 px tall label (6x4 landscape); the box starts 40 px above the bottom.
    const low = { ...name, autoHeight: true, y: 812 - 80 };
    const warnings = datasetWarnings({ ...doc, elements: [low] }, dataset, measure);
    expect(warnings.map((w) => [w.row, w.message])).toEqual([
      [1, "“name” is empty"],
      [2, "“name” grows past the edge of the label and will be cut off"],
      [3, "“name” is empty"],
    ]);
  });

  it("ignores unbound text", () => {
    const unbound = { ...doc, elements: [{ ...name, binding: undefined, text: "" }] };
    expect(datasetWarnings(unbound, dataset, measure)).toEqual([]);
  });
});
