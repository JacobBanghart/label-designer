/**
 * The editor's tools for an AI agent running in the same browser (WebMCP,
 * docs/agents.md). Each is a name, a description and a JSON Schema for its
 * input, and a handler that works on the open label through an AgentHost: the
 * same actions a person's clicks dispatch, so every change is one undo step.
 *
 * There is deliberately no print tool. An agent can prepare a label and
 * export a file; printing stays the person's click.
 *
 * Nothing here knows about the browser API that offers these tools to an
 * agent; adapter.ts does, so a change in that still-moving API is a change to
 * one file. Text returned to the agent is in English (it is read by a model,
 * not shown on screen), except reasons the app already words for people.
 */

import { validateBarcode, SYMBOLOGIES, type Symbology } from "../core/barcode/index.ts";
import type { BarcodeElement, LabelDocument, TextElement } from "../core/document.ts";
import {
  documentGeometry,
  isLabelSizeId,
  PRESET_SIZES,
  validateCustomSize,
  type CustomLabelSize,
  type Orientation,
} from "../core/label.ts";
import { barcodeError, boundNames, missingNames, type Dataset } from "../core/merge.ts";
import { BUNDLED_FONTS, GENERIC_FAMILIES } from "../core/fonts.ts";
import { parseCsv } from "../editor/csv.ts";
import { fitBarcodeBox } from "../editor/barcodeFit.ts";
import { createBarcodeElement, createTextElement } from "../editor/operations.ts";
import { placeFree } from "../editor/placement.ts";
import { barcodeProblems } from "../editor/preflight.ts";
import type { EditorAction } from "../editor/store.ts";
import { parseLabelFile } from "../storage/local.ts";

/** What the tools need from the editor. App.tsx provides the real one. */
export interface AgentHost {
  /** The open label, bindings unresolved (what Export → JSON writes). */
  doc(): LabelDocument;
  /** The open label's merge data. */
  dataset(): Dataset;
  /** Change the open label, exactly as the editor's own controls do. */
  dispatch(action: EditorAction): void;
  /**
   * Open a label (and its data) as a new label, never over an existing one:
   * the path a label link takes. Only called with input that has passed
   * parseLabelFile and parseCsv.
   */
  openLabel(json: string, csv: string | null): void;
  /** Replace the open label's merge data, with Undo in the notice. */
  setData(dataset: Dataset): void;
  /** Run one of the editor's Export menu entries: the same checks, the same download. */
  exportFile(format: ExportFormat): Promise<void>;
  /** Tell the person, on screen, that an agent changed their label. */
  notify(): void;
  /** Resolves once the editor shows the changes dispatched so far. */
  settle(): Promise<void>;
}

export const EXPORT_FORMATS = ["png", "pdf", "zpl", "json"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export type ToolInput = Record<string, unknown>;

/** What a tool hands back: data for the agent, or why it refused. */
export type ToolResult = { ok: true; [key: string]: unknown } | { ok: false; error: string };

export interface AgentTool {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /** True for tools that change nothing. */
  readOnly: boolean;
  execute(input: ToolInput, host: AgentHost): Promise<ToolResult>;
}

/** A refusal: the agent reads `error` and can try again. */
class InputError extends Error {}

function fail(error: string): ToolResult {
  return { ok: false, error };
}

/* Small input readers. The browser does not validate input against the
 * schema, so every tool checks its own. */

function str(input: ToolInput, key: string, required: true): string;
function str(input: ToolInput, key: string, required?: false): string | undefined;
function str(input: ToolInput, key: string, required = false): string | undefined {
  const value = input[key];
  if (value === undefined || value === null) {
    if (required) throw new InputError(`"${key}" is required.`);
    return undefined;
  }
  if (typeof value !== "string") throw new InputError(`"${key}" must be a string.`);
  return value;
}

function int(input: ToolInput, key: string, min: number, max: number): number | undefined {
  const value = input[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new InputError(`"${key}" must be a number.`);
  }
  const rounded = Math.round(value);
  if (rounded < min || rounded > max) {
    throw new InputError(`"${key}" must be between ${min} and ${max}.`);
  }
  return rounded;
}

function bool(input: ToolInput, key: string): boolean | undefined {
  const value = input[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "boolean") throw new InputError(`"${key}" must be true or false.`);
  return value;
}

function oneOf<T extends string>(
  input: ToolInput,
  key: string,
  options: readonly T[],
): T | undefined {
  const value = input[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string" || !options.includes(value as T)) {
    throw new InputError(`"${key}" must be one of: ${options.join(", ")}.`);
  }
  return value as T;
}

/** Largest coordinate or size accepted, in dots: a 4x6 at 300 DPI is 1800 tall. */
const MAX_DOTS = 20_000;

/** Position and size in dots, shared by the add_* tools. */
const BOX_PROPERTIES = {
  x: { type: "integer", description: "Left edge in dots. Omit to place in free space." },
  y: { type: "integer", description: "Top edge in dots. Omit to place in free space." },
  widthPx: { type: "integer", minimum: 1, description: "Box width in dots." },
  heightPx: { type: "integer", minimum: 1, description: "Box height in dots." },
} as const;

function box(input: ToolInput) {
  return {
    x: int(input, "x", -MAX_DOTS, MAX_DOTS),
    y: int(input, "y", -MAX_DOTS, MAX_DOTS),
    widthPx: int(input, "widthPx", 1, MAX_DOTS),
    heightPx: int(input, "heightPx", 1, MAX_DOTS),
  };
}

/** `el` with the given box applied; placed in free space when no position is given. */
function placed<T extends TextElement | BarcodeElement>(
  doc: LabelDocument,
  el: T,
  given: ReturnType<typeof box>,
): T {
  const sized: T = {
    ...el,
    ...(given.widthPx !== undefined ? { widthPx: given.widthPx } : {}),
    ...(given.heightPx !== undefined ? { heightPx: given.heightPx } : {}),
  };
  if (given.x === undefined && given.y === undefined) return placeFree(doc, sized);
  return { ...sized, x: given.x ?? sized.x, y: given.y ?? sized.y };
}

function summary(doc: LabelDocument, dataset: Dataset) {
  const { widthPx, heightPx } = documentGeometry(doc);
  return {
    name: doc.name,
    sizeId: doc.sizeId,
    orientation: doc.orientation,
    dpi: doc.dpi,
    widthPx,
    heightPx,
    elements: doc.elements.length,
    mergeData: { columns: dataset.names, records: dataset.records.length },
  };
}

function addBarcode(input: ToolInput, host: AgentHost, symbology: Symbology): ToolResult {
  const value = str(input, "value", true);
  const ecc = oneOf(input, "ecc", ["L", "M", "Q", "H"] as const) ?? "M";
  const binding = str(input, "binding");
  const given = box(input);
  const invalid = validateBarcode({ symbology, value, ecc });
  if (invalid) return fail(invalid);

  const doc = host.doc();
  const base = { ...createBarcodeElement(doc, symbology), value, ecc };
  // The default box was sized for a sample value; the real one may be longer.
  const fitted = given.widthPx === undefined ? fitBarcodeBox(base) : base;
  const el: BarcodeElement = {
    ...placed(doc, fitted, given),
    showText: bool(input, "showText") ?? symbology !== "qr",
    ...(binding ? { binding } : {}),
  };
  const unfit = barcodeError(el);
  if (unfit) return fail(`${unfit} Make the box larger, or leave widthPx and heightPx out.`);
  host.dispatch({ type: "addElement", element: el });
  host.notify();
  return { ok: true, id: el.id, element: el };
}

const VALUE_DESCRIPTION =
  "Check digits are verified, never added: an ean13 is 13 digits (or a 12-digit UPC-A with its check digit), an itf14 is 14 digits, gs1_128 uses (AI) brackets.";

export const TOOLS: readonly AgentTool[] = [
  {
    name: "get_label",
    title: "Get the open label",
    description:
      "Describe the label open in the No BS Labels editor: its JSON (the label document format, schema at /schema/label-document.v1.json), its size in printer dots, its merge data columns and record count, and any barcode that would print as nothing.",
    inputSchema: { type: "object", properties: {} },
    readOnly: true,
    async execute(_input, host) {
      const doc = host.doc();
      const dataset = host.dataset();
      return {
        ok: true,
        ...summary(doc, dataset),
        problems: barcodeProblems(doc).map(({ elementId, message }) => ({ elementId, message })),
        label: doc,
      };
    },
  },
  {
    name: "open_label",
    title: "Open a label",
    description:
      "Open a label document (JSON, as in /schema/label-document.v1.json) in the editor as a new label, optionally with merge data as CSV. It never replaces a label the person has. The person checks it and prints it themselves.",
    inputSchema: {
      type: "object",
      properties: {
        label: {
          description: "The label document, as an object or as JSON text.",
          type: ["object", "string"],
        },
        csv: {
          type: "string",
          description:
            "Optional merge data: a header row of column names, then one row per label. Elements bind to columns with `binding`.",
        },
      },
      required: ["label"],
    },
    readOnly: false,
    async execute(input, host) {
      const raw = input.label;
      if (raw === undefined || raw === null) throw new InputError('"label" is required.');
      const json = typeof raw === "string" ? raw : JSON.stringify(raw);
      const parsed = parseLabelFile(json);
      if (!parsed.ok) return fail(parsed.reason);
      const csv = str(input, "csv") ?? null;
      let columns: string[] = [];
      if (csv !== null) {
        const table = parseCsv(csv);
        if (!table.ok) return fail(`The CSV could not be read: ${table.error}`);
        columns = table.parsed.headers;
        const missing = missingNames(parsed.doc, { names: columns, records: [] });
        if (missing.length > 0) {
          return fail(`The CSV has no column for these bindings: ${missing.join(", ")}.`);
        }
      }
      host.openLabel(json, csv);
      return { ok: true, opened: parsed.doc.name, ...(csv !== null ? { columns } : {}) };
    },
  },
  {
    name: "set_label_size",
    title: "Set the label size",
    description: `Change the open label's stock size and/or orientation; the elements are kept. sizeId is one of the known stocks (${PRESET_SIZES.map((size) => size.id).join(", ")}, or a DYMO, Brother DK or Avery part number from the schema), or give customSize in inches instead.`,
    inputSchema: {
      type: "object",
      properties: {
        sizeId: { type: "string", description: 'A stock id, e.g. "4x6" or "2x1".' },
        customSize: {
          type: "object",
          description: "A size not in the list, in inches.",
          properties: {
            shape: { enum: ["rect", "round"] },
            widthIn: { type: "number" },
            heightIn: { type: "number" },
          },
          required: ["widthIn", "heightIn"],
        },
        orientation: { enum: ["portrait", "landscape"] },
      },
    },
    readOnly: false,
    async execute(input, host) {
      const sizeId = str(input, "sizeId");
      const orientation = oneOf<Orientation>(input, "orientation", ["portrait", "landscape"]);
      const customRaw = input.customSize;
      if (sizeId !== undefined && customRaw !== undefined) {
        return fail('Give either "sizeId" or "customSize", not both.');
      }
      if (sizeId === undefined && customRaw === undefined && orientation === undefined) {
        return fail('Give "sizeId", "customSize" or "orientation".');
      }
      let custom: CustomLabelSize | undefined;
      if (customRaw !== undefined) {
        const checked = validateCustomSize({ shape: "rect", ...(customRaw as object) });
        if (!checked.ok) return fail(checked.reason);
        custom = checked.size;
      }
      if (sizeId !== undefined && !isLabelSizeId(sizeId)) {
        return fail(`Unknown sizeId ${JSON.stringify(sizeId)}. Use customSize for other sizes.`);
      }
      if (sizeId !== undefined && isLabelSizeId(sizeId)) {
        host.dispatch({ type: "setSize", sizeId });
      }
      if (custom) host.dispatch({ type: "setStock", size: custom });
      if (orientation) host.dispatch({ type: "setOrientation", orientation });
      host.notify();
      await host.settle();
      return { ok: true, ...summary(host.doc(), host.dataset()) };
    },
  },
  {
    name: "add_text",
    title: "Add text",
    description:
      "Add a text box to the open label. Positions and sizes are in printer dots at the label's DPI (get_label gives the label's size). Set `binding` to a merge data column to fill it per record; `text` then shows without data.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "The text; \\n for a new line." },
        ...BOX_PROPERTIES,
        fontSizePx: { type: "integer", minimum: 8, description: "Type size in dots." },
        fontFamily: {
          type: "string",
          description: `One of: ${[...GENERIC_FAMILIES, ...BUNDLED_FONTS.map((f) => f.family)].join(", ")}.`,
        },
        bold: { type: "boolean" },
        italic: { type: "boolean" },
        align: { enum: ["left", "center", "right"] },
        shrinkToFit: {
          type: "boolean",
          description: "Shrink the type to fit the box instead of growing the box.",
        },
        binding: { type: "string", description: "A merge data column name." },
      },
      required: ["text"],
    },
    readOnly: false,
    async execute(input, host) {
      const text = str(input, "text", true);
      const given = box(input);
      const fontSizePx = int(input, "fontSizePx", 8, 2000);
      const fontFamily = str(input, "fontFamily");
      const families: readonly string[] = [
        ...GENERIC_FAMILIES,
        ...BUNDLED_FONTS.map((f) => f.family),
      ];
      if (fontFamily !== undefined && !families.includes(fontFamily)) {
        return fail(`"fontFamily" must be one of: ${families.join(", ")}.`);
      }
      const shrinkToFit = bool(input, "shrinkToFit");
      const binding = str(input, "binding");
      const doc = host.doc();
      const base = createTextElement(doc, text);
      const el: TextElement = {
        ...placed(
          doc,
          {
            ...base,
            ...(fontSizePx !== undefined
              ? { fontSizePx, heightPx: Math.ceil(fontSizePx * 1.2) }
              : {}),
          },
          given,
        ),
        ...(fontFamily !== undefined ? { fontFamily } : {}),
        bold: bool(input, "bold") ?? false,
        italic: bool(input, "italic") ?? false,
        align: oneOf(input, "align", ["left", "center", "right"] as const) ?? "left",
        ...(shrinkToFit ? { shrinkToFit: true, autoHeight: false } : {}),
        ...(binding ? { binding } : {}),
      };
      host.dispatch({ type: "addElement", element: el });
      host.notify();
      return { ok: true, id: el.id, element: el };
    },
  },
  {
    name: "add_barcode",
    title: "Add a barcode",
    description: `Add a barcode to the open label: ${SYMBOLOGIES.join(", ")}. ${VALUE_DESCRIPTION} Leave widthPx and heightPx out to size it for its value at a bar width that scans. Refused, with the reason, if the value is invalid or the box too small.`,
    inputSchema: {
      type: "object",
      properties: {
        symbology: { enum: [...SYMBOLOGIES] },
        value: { type: "string" },
        ...BOX_PROPERTIES,
        showText: { type: "boolean", description: "Print the value under a linear barcode." },
        ecc: { enum: ["L", "M", "Q", "H"], description: "QR error correction; default M." },
        binding: { type: "string", description: "A merge data column name." },
      },
      required: ["symbology", "value"],
    },
    readOnly: false,
    async execute(input, host) {
      const symbology = oneOf(input, "symbology", SYMBOLOGIES);
      if (symbology === undefined) throw new InputError('"symbology" is required.');
      return addBarcode(input, host, symbology);
    },
  },
  {
    name: "add_qr_code",
    title: "Add a QR code",
    description:
      "Add a QR code to the open label: a URL, text, or a Wi-Fi string such as WIFI:T:WPA;S:name;P:password;;. Leave widthPx and heightPx out for a size that scans.",
    inputSchema: {
      type: "object",
      properties: {
        value: { type: "string" },
        ...BOX_PROPERTIES,
        ecc: { enum: ["L", "M", "Q", "H"], description: "Error correction; default M." },
        binding: { type: "string", description: "A merge data column name." },
      },
      required: ["value"],
    },
    readOnly: false,
    async execute(input, host) {
      return addBarcode(input, host, "qr");
    },
  },
  {
    name: "set_merge_data",
    title: "Set merge data",
    description:
      "Replace the open label's merge data with CSV text: a header row of column names, then one row per label. Elements with a `binding` take that column's value; Print then prints a label per row. The person can undo it.",
    inputSchema: {
      type: "object",
      properties: { csv: { type: "string" } },
      required: ["csv"],
    },
    readOnly: false,
    async execute(input, host) {
      const csv = str(input, "csv", true);
      const table = parseCsv(csv);
      if (!table.ok) return fail(`The CSV could not be read: ${table.error}`);
      const dataset: Dataset = { names: table.parsed.headers, records: table.parsed.rows };
      host.setData(dataset);
      const bound = boundNames(host.doc()).map((name) => name.trim().toLowerCase());
      return {
        ok: true,
        columns: dataset.names,
        records: dataset.records.length,
        // Bindings with no column show their placeholder on every label.
        bindingsWithoutColumn: missingNames(host.doc(), dataset),
        columnsNotOnLabel: dataset.names.filter(
          (name) => !bound.includes(name.trim().toLowerCase()),
        ),
      };
    },
  },
  {
    name: "export_file",
    title: "Export a file",
    description:
      "Download the open label as a file to the person's computer, as the Export menu does: png (1-bit, at printer resolution), pdf (page the size of the label), zpl (Zebra printer language) or json (the label document). With merge data, the record on screen is exported. This does not print.",
    inputSchema: {
      type: "object",
      properties: { format: { enum: [...EXPORT_FORMATS] } },
      required: ["format"],
    },
    readOnly: false,
    async execute(input, host) {
      const format = oneOf(input, "format", EXPORT_FORMATS);
      if (format === undefined) throw new InputError('"format" is required.');
      const problems = format === "json" ? [] : barcodeProblems(host.doc());
      if (problems.length > 0) {
        return fail(`A barcode would print as nothing: ${problems[0]!.message}`);
      }
      await host.exportFile(format);
      return { ok: true, format };
    },
  },
];

/**
 * Runs a tool by name: the one entry point adapter.ts uses. Bad input and
 * unexpected errors come back as a refusal rather than a throw, so the agent
 * always gets a reason.
 */
export async function runTool(name: string, input: unknown, host: AgentHost): Promise<ToolResult> {
  const tool = TOOLS.find((candidate) => candidate.name === name);
  if (!tool) return fail(`No tool named ${JSON.stringify(name)}.`);
  const args =
    typeof input === "object" && input !== null && !Array.isArray(input)
      ? (input as ToolInput)
      : {};
  try {
    const result = await tool.execute(args, host);
    // So the next call sees this one's changes.
    await host.settle();
    return result;
  } catch (error) {
    if (error instanceof InputError) return fail(error.message);
    return fail(error instanceof Error ? error.message : String(error));
  }
}
