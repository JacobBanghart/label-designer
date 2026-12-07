/**
 * Custom sizes and per-label DPI arrived without a schema bump. These hold the
 * promise that made that safe: every document written before them -- preset
 * size, 203 DPI -- loads exactly as it was, and the import validator takes the
 * new shapes while refusing nonsense.
 */

import { describe, expect, it } from "vite-plus/test";

import simicExample from "../../examples/simic-order-label.json?raw";
import calibrationExample from "../../examples/calibration-4x6.json?raw";
import { SCHEMA_VERSION, type LabelDocument } from "../core/document.ts";
import { simicOrderLabel } from "../core/fixtures/index.ts";
import { documentGeometry } from "../core/label.ts";
import { createDocument, setCustomLabelSize, setDocumentDpi } from "../editor/operations.ts";
import { TEMPLATES } from "../editor/templates.ts";
import { migrate, parseLabelFile } from "./local.ts";

function load(text: string): LabelDocument {
  const result = parseLabelFile(text);
  if (!result.ok) throw new Error(result.reason);
  return result.doc;
}

function reason(value: unknown): string {
  const result = parseLabelFile(JSON.stringify(value));
  if (result.ok) throw new Error(`expected a refusal of ${JSON.stringify(value)}`);
  return result.reason;
}

describe("existing documents load unchanged", () => {
  const files: [string, string][] = [
    ["examples/simic-order-label.json", simicExample],
    ["examples/calibration-4x6.json", calibrationExample],
    ["the simicOrderLabel fixture", JSON.stringify(simicOrderLabel())],
    ...TEMPLATES.map((t): [string, string] => [`the ${t.id} template`, JSON.stringify(t.build())]),
  ];

  for (const [name, text] of files) {
    it(`${name}: imports and loads from storage exactly as written`, () => {
      const original = JSON.parse(text) as LabelDocument;
      expect(original.schemaVersion).toBe(SCHEMA_VERSION);
      expect(original.dpi).toBe(203);
      expect("customSize" in original).toBe(false);

      // The one change is the pre-existing verticalAlign default, which the
      // examples predate; nothing about size or resolution moves.
      const expected = {
        ...original,
        elements: original.elements.map((el) =>
          el.kind === "text" ? { ...el, verticalAlign: el.verticalAlign ?? "top" } : el,
        ),
      };
      expect(load(text)).toEqual(expected);
      expect(migrate(JSON.parse(text))).toEqual(expected);
      // Same geometry as before custom sizes existed: preset, at 203 DPI.
      expect(documentGeometry(load(text)).dpi).toBe(203);
    });
  }

  it("still upgrades a v0 document with no dpi to 203", () => {
    const { schemaVersion: _v, dpi: _d, ...v0 } = JSON.parse(simicExample) as LabelDocument;
    const loaded = migrate(v0);
    expect(loaded?.dpi).toBe(203);
    expect(loaded?.sizeId).toBe("4x6");
    expect(loaded?.schemaVersion).toBe(SCHEMA_VERSION);
  });
});

describe("new shapes round-trip through Export -> Import", () => {
  const custom = setDocumentDpi(
    setCustomLabelSize(
      { ...createDocument("4x6"), name: "Jar lid" },
      { shape: "rect", widthIn: 50 / 25.4, heightIn: 30 / 25.4, cornerRadiusIn: 0.1 },
    ),
    300,
  );
  const round = setCustomLabelSize(createDocument("4x6"), {
    shape: "round",
    widthIn: 2,
    heightIn: 2,
  });

  for (const doc of [custom, round, setDocumentDpi(createDocument("2x1"), 300)]) {
    it(`${doc.sizeId} ${doc.customSize?.shape ?? ""} at ${doc.dpi} DPI`, () => {
      const text = JSON.stringify(doc, null, 2);
      expect(load(text)).toEqual(doc);
      expect(migrate(JSON.parse(text))).toEqual(doc);
    });
  }

  it("keeps the geometry of a metric custom size", () => {
    expect(documentGeometry(load(JSON.stringify(custom)))).toMatchObject({
      widthPx: 591,
      heightPx: 354,
      dpi: 300,
      cornerRadiusPx: 30,
    });
  });

  it("drops a stray customSize from a preset document", () => {
    const stray = {
      ...createDocument("2x1"),
      customSize: { shape: "rect", widthIn: 9, heightIn: 9 },
    };
    expect("customSize" in load(JSON.stringify(stray))).toBe(false);
  });
});

describe("the import validator refuses nonsense", () => {
  const base = createDocument("4x6");

  it("a custom size with no dimensions, or impossible ones", () => {
    expect(reason({ ...base, sizeId: "custom" })).toMatch(/custom label size.*missing/);
    expect(
      reason({ ...base, sizeId: "custom", customSize: { shape: "rect", widthIn: 0, heightIn: 2 } }),
    ).toMatch(/between 0.5 and 12 in/);
    expect(
      reason({
        ...base,
        sizeId: "custom",
        customSize: { shape: "rect", widthIn: 2, heightIn: 900 },
      }),
    ).toMatch(/between 0.5 and 12 in/);
    expect(
      reason({
        ...base,
        sizeId: "custom",
        customSize: { shape: "star", widthIn: 2, heightIn: 2 },
      }),
    ).toMatch(/shape/);
    expect(
      reason({
        ...base,
        sizeId: "custom",
        customSize: { shape: "round", widthIn: 2, heightIn: 3 },
      }),
    ).toMatch(/round label/);
  });

  it("a DPI this build does not support", () => {
    for (const dpi of [0, -203, 72, 600, "300", null, Number.MAX_VALUE]) {
      expect(reason({ ...base, dpi })).toMatch(/printer resolution .* Supported: 203 and 300 DPI/);
    }
  });

  it("storage falls back to a safe default instead of losing the design", () => {
    const loaded = migrate({ ...base, sizeId: "custom", customSize: { shape: "rect" }, dpi: 9 });
    expect(loaded).toMatchObject({ sizeId: "4x6", dpi: 203 });
    expect(loaded && "customSize" in loaded).toBe(false);
  });
});
