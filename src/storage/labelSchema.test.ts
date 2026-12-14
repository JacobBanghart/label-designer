/**
 * public/schema/label-document.v1.json is the label format as published for
 * agents and other tools (docs/agents.md). It is written by hand, so these
 * tests keep it in step with the code: everything the app writes validates
 * against it, everything that validates is something Import accepts, and its
 * lists (sizes, resolutions, barcodes, fonts) are the code's own.
 *
 * The checker below implements only the JSON Schema 2020-12 keywords the
 * schema uses, and fails on any other, so the schema cannot quietly depend on
 * a rule nothing here enforces. No validator dependency for one file.
 */

import { describe, expect, it } from "vite-plus/test";

import agentsGuide from "../../docs/agents.md?raw";
import schemaText from "../../public/schema/label-document.v1.json?raw";
import { layoutBarcode, SYMBOLOGIES } from "../core/barcode/index.ts";
import { isBarcodeElement, SCHEMA_VERSION, type LabelDocument } from "../core/document.ts";
import { BUNDLED_FONTS, GENERIC_FAMILIES } from "../core/fonts.ts";
import { CUSTOM_SIZE_ID, LABEL_SIZES } from "../core/label.ts";
import { SUPPORTED_DPIS } from "../core/units.ts";
import {
  addElement,
  createBarcodeElement,
  createDocument,
  createShapeElement,
  createTextElement,
  polylineFromPoints,
  setCustomLabelSize,
} from "../editor/operations.ts";
import { createImageElement } from "../editor/importImage.ts";
import { outOfBoundsIds } from "../editor/bounds.ts";
import { TEMPLATES } from "../editor/templates.ts";
import { parseLabelFile } from "./local.ts";

type Schema = Record<string, unknown>;
const schema = JSON.parse(schemaText) as Schema;

const ANNOTATIONS = new Set(["$schema", "$id", "title", "description", "examples", "$defs"]);

function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  return typeof value;
}

function resolve(ref: string): Schema {
  const match = /^#\/\$defs\/([\w-]+)$/.exec(ref);
  const target = match ? (schema.$defs as Record<string, Schema>)[match[1]!] : undefined;
  if (!target) throw new Error(`unresolvable $ref ${ref}`);
  return target;
}

/** The problems with `value` under `node`, as "path: problem" strings; none means valid. */
function check(node: Schema, value: unknown, path = "$"): string[] {
  const problems: string[] = [];
  for (const [key, rule] of Object.entries(node)) {
    if (ANNOTATIONS.has(key) || key === "then" || key === "else") continue;
    switch (key) {
      case "$ref":
        problems.push(...check(resolve(rule as string), value, path));
        break;
      case "type": {
        const actual = typeOf(value);
        if (actual !== rule && !(rule === "number" && actual === "integer")) {
          problems.push(`${path}: expected ${String(rule)}, got ${actual}`);
        }
        break;
      }
      case "const":
        if (value !== rule) problems.push(`${path}: expected ${JSON.stringify(rule)}`);
        break;
      case "enum":
        if (!(rule as unknown[]).includes(value)) {
          problems.push(`${path}: ${JSON.stringify(value)} is not one of the allowed values`);
        }
        break;
      case "minimum":
        if (typeof value === "number" && value < (rule as number)) {
          problems.push(`${path}: below ${String(rule)}`);
        }
        break;
      case "maximum":
        if (typeof value === "number" && value > (rule as number)) {
          problems.push(`${path}: above ${String(rule)}`);
        }
        break;
      case "exclusiveMinimum":
        if (typeof value === "number" && value <= (rule as number)) {
          problems.push(`${path}: not above ${String(rule)}`);
        }
        break;
      // JSON Schema counts code points, as Array.from does.
      case "minLength":
        if (typeof value === "string" && Array.from(value).length < (rule as number)) {
          problems.push(`${path}: shorter than ${String(rule)}`);
        }
        break;
      case "pattern":
        if (typeof value === "string" && !new RegExp(rule as string, "u").test(value)) {
          problems.push(`${path}: does not match ${String(rule)}`);
        }
        break;
      case "required":
        if (typeOf(value) === "object") {
          for (const name of rule as string[]) {
            if (!(name in (value as object))) problems.push(`${path}: missing ${name}`);
          }
        }
        break;
      case "properties":
        if (typeOf(value) === "object") {
          for (const [name, sub] of Object.entries(rule as Record<string, Schema>)) {
            if (name in (value as object)) {
              problems.push(
                ...check(sub, (value as Record<string, unknown>)[name], `${path}.${name}`),
              );
            }
          }
        }
        break;
      case "additionalProperties":
        if (rule !== false) throw new Error("only additionalProperties: false is supported");
        if (typeOf(value) === "object") {
          const known = Object.keys((node.properties ?? {}) as object);
          for (const name of Object.keys(value as object)) {
            if (!known.includes(name)) problems.push(`${path}: unexpected property ${name}`);
          }
        }
        break;
      case "items":
        if (Array.isArray(value)) {
          value.forEach((item, index) => {
            problems.push(...check(rule as Schema, item, `${path}[${index}]`));
          });
        }
        break;
      case "oneOf": {
        const passing = (rule as Schema[]).filter((sub) => check(sub, value, path).length === 0);
        if (passing.length !== 1) {
          problems.push(`${path}: matches ${passing.length} of the oneOf branches, not exactly 1`);
        }
        break;
      }
      case "not":
        if (check(rule as Schema, value, path).length === 0)
          problems.push(`${path}: matches "not"`);
        break;
      case "if": {
        const branch = check(rule as Schema, value, path).length === 0 ? node.then : node.else;
        if (branch) problems.push(...check(branch as Schema, value, path));
        break;
      }
      default:
        throw new Error(`the test's checker does not implement "${key}" (at ${path})`);
    }
  }
  return problems;
}

function expectValid(doc: unknown, what: string): void {
  expect(check(schema, doc), what).toEqual([]);
  const imported = parseLabelFile(JSON.stringify(doc));
  expect(imported.ok, `${what}: ${imported.ok ? "" : imported.reason}`).toBe(true);
}

/** Everything on the label, and every barcode encodes in its box. */
function expectPrints(doc: LabelDocument, what: string): void {
  expect(outOfBoundsIds(doc), what).toEqual([]);
  for (const el of doc.elements.filter(isBarcodeElement)) {
    const spec = { symbology: el.symbology, value: el.value, ecc: el.ecc };
    expect(layoutBarcode(spec, el).ok, `${what}: ${el.value}`).toBe(true);
  }
}

const examples = import.meta.glob<string>("../../examples/*.json", {
  eager: true,
  query: "?raw",
  import: "default",
});

/** A 1x1 black PNG, standing in for an imported picture. */
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==";

/** One of every element kind, each made the way the editor makes it. */
function everyKind(): LabelDocument {
  let doc = createDocument("4x6");
  doc = addElement(doc, { ...createTextElement(doc), binding: "name", autoHeight: true });
  for (const kind of ["rect", "ellipse", "line", "arrow"] as const) {
    doc = addElement(doc, createShapeElement(doc, kind));
  }
  doc = addElement(doc, polylineFromPoints(doc, "freehand", [10, 10, 40, 60, 90, 20])!);
  for (const symbology of SYMBOLOGIES) doc = addElement(doc, createBarcodeElement(doc, symbology));
  doc = addElement(
    doc,
    createImageElement(doc, { src: PNG, widthPx: 1, heightPx: 1, photo: false, name: "dot.png" }),
  );
  return doc;
}

describe("the published label schema", () => {
  it("is JSON Schema 2020-12 at the address docs/agents.md gives", () => {
    expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(schema.$id).toBe("https://nobslabels.com/schema/label-document.v1.json");
  });

  it("is for this version of the format", () => {
    const props = schema.properties as Record<string, Schema>;
    expect(props.schemaVersion!.const).toBe(SCHEMA_VERSION);
  });

  it("lists exactly the sizes, resolutions, barcodes and fonts the app has", () => {
    const props = schema.properties as Record<string, Schema>;
    const defs = schema.$defs as Record<string, Schema>;
    expect(props.sizeId!.enum).toEqual([...LABEL_SIZES.map((size) => size.id), CUSTOM_SIZE_ID]);
    expect(props.dpi!.enum).toEqual(SUPPORTED_DPIS);
    const barcode = defs.barcode!.properties as Record<string, Schema>;
    expect(barcode.symbology!.enum).toEqual(SYMBOLOGIES);
    const text = defs.text!.properties as Record<string, Schema>;
    expect(text.fontFamily!.examples).toEqual([
      ...GENERIC_FAMILIES,
      ...BUNDLED_FONTS.map((font) => font.family),
    ]);
  });

  it.each(Object.entries(examples))("accepts %s, as Import does", (path, text) => {
    expectValid(JSON.parse(text), path);
  });

  it.each(Object.entries(examples))("%s is a label that prints as it is", (path, text) => {
    expectPrints(JSON.parse(text) as LabelDocument, path);
  });

  it.each(TEMPLATES.map((template) => [template.id, template] as const))(
    "accepts the built-in %s template, as Import does",
    (_, template) => {
      expectValid(template.build(), template.id);
    },
  );

  it("accepts the label in docs/agents.md, as Import does", () => {
    const blocks = [...agentsGuide.matchAll(/```json\n([\s\S]*?)```/g)].map((match) => match[1]!);
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) {
      expectValid(JSON.parse(block), "docs/agents.md");
      expectPrints(JSON.parse(block) as LabelDocument, "docs/agents.md");
    }
  });

  it("accepts every element kind as the editor makes it", () => {
    const doc = everyKind();
    expect(new Set(doc.elements.map((el) => el.kind))).toEqual(
      new Set(["text", "rect", "ellipse", "line", "arrow", "freehand", "barcode", "image"]),
    );
    expectValid(doc, "every kind");
  });

  it("accepts a custom size, landscape, at 300 DPI", () => {
    const doc = setCustomLabelSize(createDocument("4x6"), {
      shape: "rect",
      widthIn: 2.5,
      heightIn: 1.5,
      cornerRadiusIn: 0.1,
    });
    expectValid({ ...doc, orientation: "landscape", dpi: 300 }, "custom");
  });

  /* The checker is only worth something if it says no. */
  it.each<[string, (doc: Record<string, unknown>) => unknown]>([
    ["an unknown size", (doc) => ({ ...doc, sizeId: "3x9" })],
    ["a resolution the app lacks", (doc) => ({ ...doc, dpi: 600 })],
    ["a newer format", (doc) => ({ ...doc, schemaVersion: 2 })],
    ["custom without customSize", (doc) => ({ ...doc, sizeId: "custom" })],
    [
      "customSize on a preset",
      (doc) => ({ ...doc, customSize: { shape: "rect", widthIn: 2, heightIn: 1 } }),
    ],
    ["a stray top-level field", (doc) => ({ ...doc, colour: "red" })],
    ["an unknown element kind", (doc) => ({ ...doc, elements: [{ kind: "star" }] })],
    [
      "a text element without its font size",
      (doc) => {
        const { fontSizePx: _, ...text } = createTextElement(createDocument());
        return { ...doc, elements: [text] };
      },
    ],
    [
      "an image that is not a PNG data URI",
      (doc) => {
        const image = createImageElement(createDocument(), {
          src: "https://example.com/logo.png",
          widthPx: 1,
          heightPx: 1,
          photo: false,
        });
        return { ...doc, elements: [image] };
      },
    ],
  ])("refuses %s", (_, change) => {
    const doc = change({ ...createDocument() } as Record<string, unknown>);
    expect(check(schema, doc)).not.toEqual([]);
  });
});
