/// <reference types="node" />
/**
 * What the command-line tool and its MCP server can do, in one place: check a
 * label, render it to a file, and make a label link. Both front ends (main.ts
 * and mcp.ts) call these, so they behave the same.
 *
 * Everything runs on the app's own code -- the import check, the rasterizer,
 * the ZPL, TSPL, ESC/POS, PNG and PDF encoders and the merge run -- with
 * @napi-rs/canvas (already the test suite's canvas) in place of the
 * browser's. No DOM, no Konva.
 *
 * It only ever writes files. Nothing here prints or opens a network
 * connection: images in a label are decoded only from data: URIs, never
 * fetched or read from a path, and links are made, not followed.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";

import type { CanvasLike } from "../src/core/canvas.ts";
import type { LabelDocument } from "../src/core/document.ts";
import { DEFAULT_ESCPOS_SETTINGS, encodeEscPos } from "../src/core/escpos.ts";
import { BUNDLED_FONTS } from "../src/core/fonts.ts";
import { documentGeometry, documentSheet } from "../src/core/label.ts";
import { missingNames, resolveDocument, validateDataset, type Dataset } from "../src/core/merge.ts";
import { encodeMonoRasterAsPng } from "../src/core/png.ts";
import type { MonoRaster } from "../src/core/raster.ts";
import { DEFAULT_TSPL_SETTINGS, encodeTspl } from "../src/core/tspl.ts";
import { SUPPORTED_DPIS } from "../src/core/units.ts";
import { DEFAULT_ZPL_SETTINGS, encodeZpl } from "../src/core/zpl.ts";
import { outOfBoundsIds } from "../src/editor/bounds.ts";
import { documentDpi, setDocumentDpi } from "../src/editor/operations.ts";
import { parseCsv, parseTable } from "../src/editor/csv.ts";
import { renderMergeRun } from "../src/editor/mergeExport.ts";
import { barcodeProblems } from "../src/editor/preflight.ts";
import { layOutSheets, slotsPerSheet } from "../src/editor/sheetLayout.ts";
import { rasterizeDocument, type RasterizeOptions } from "../src/raster/index.ts";
import { encodeLabelPayload, MAX_LINK_JSON_BYTES } from "../src/storage/labelLink.ts";
import { parseLabelFile } from "../src/storage/local.ts";
import { checkSchema, type Schema } from "../src/storage/schemaCheck.ts";
import { buildPdf } from "../src/transports/pdf/index.ts";
import { buildSheetPdf } from "../src/transports/pdf/sheets.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** A refusal with a reason the caller (a person or an agent) can act on. */
export class ToolError extends Error {}

/** Where a label and its merge data come from. One of label/labelFile is required. */
export interface LabelInput {
  /** The label document, as an object or JSON text. */
  label?: unknown;
  /** A path to a label .json file, or "-" for stdin (command line only). */
  labelFile?: string;
  /** Merge data as CSV text. */
  csv?: string;
  /** A path to merge data: .csv, .xlsx, .xlsm or .ods. */
  dataFile?: string;
}

export const RENDER_FORMATS = ["png", "pdf", "zpl", "tspl", "escpos"] as const;
export type RenderFormat = (typeof RENDER_FORMATS)[number];

/* ------------------------------------------------------------------------ */

let fontsRegistered = false;

/** The bundled typefaces, registered with the canvas so text matches the editor. */
function registerFonts(): void {
  if (fontsRegistered) return;
  fontsRegistered = true;
  for (const font of BUNDLED_FONTS) {
    // cli/hooks.mjs makes the URL a file path; under Vite (the tests) it is
    // a path from the project root.
    const path = existsSync(font.url) ? font.url : join(ROOT, font.url);
    GlobalFonts.registerFromPath(path, font.family);
  }
}

/** The canvas and image decoder the rasterizer uses here, in place of the browser's. */
export function nodeRasterizer(): RasterizeOptions {
  registerFonts();
  return {
    createCanvas: (width, height) => createCanvas(width, height) as unknown as CanvasLike,
    // Never a URL or a path: loadImage would fetch or read either.
    decodeImage: async (src) => {
      if (!/^data:image\/[\w.+-]+;base64,/i.test(src)) {
        throw new Error("only data: images are drawn");
      }
      return loadImage(src);
    },
  };
}

function readText(path: string, what: string): string {
  try {
    return readFileSync(path === "-" ? 0 : path, "utf8");
  } catch (error) {
    throw new ToolError(`Could not read the ${what} ${path}: ${(error as Error).message}`);
  }
}

/** The label's JSON text, from whichever input carries it. */
function labelJson(input: LabelInput): string {
  if (input.label !== undefined && input.labelFile !== undefined) {
    throw new ToolError('Give either "label" or "labelFile", not both.');
  }
  if (input.labelFile !== undefined) return readText(input.labelFile, "label file");
  if (input.label === undefined || input.label === null) {
    throw new ToolError('Give the label: "label" (the JSON) or "labelFile" (a path).');
  }
  return typeof input.label === "string" ? input.label : JSON.stringify(input.label);
}

/** The label, through the same check an imported file gets in the editor. */
export function loadLabel(input: LabelInput): { json: string; doc: LabelDocument } {
  const json = labelJson(input);
  const parsed = parseLabelFile(json);
  if (!parsed.ok) throw new ToolError(`Not a label the app can open: ${parsed.reason}`);
  return { json, doc: parsed.doc };
}

/** The merge data, read as the editor reads an imported file, or null without any. */
export async function loadData(input: LabelInput): Promise<Dataset | null> {
  if (input.csv !== undefined && input.dataFile !== undefined) {
    throw new ToolError('Give either "csv" or "dataFile", not both.');
  }
  if (input.csv === undefined && input.dataFile === undefined) return null;
  if (input.dataFile !== undefined && /\.(xlsx|xlsm|ods)$/i.test(input.dataFile)) {
    const { readSpreadsheet, LIMITS } = await import("../src/editor/spreadsheet/index.ts");
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(readFileSync(input.dataFile));
    } catch (error) {
      throw new ToolError(`Could not read ${input.dataFile}: ${(error as Error).message}`);
    }
    if (bytes.length > LIMITS.fileBytes) throw new ToolError(`${input.dataFile} is too large.`);
    const result = await readSpreadsheet(bytes, {});
    if (!result.ok) throw new ToolError(`Could not read ${input.dataFile}: ${result.error}`);
    // The first sheet with data, as the editor takes when it does not ask.
    const sheet = result.sheets.find((candidate) => candidate.rows.length > 0);
    if (!sheet) throw new ToolError(`${input.dataFile} has no data.`);
    const table = parseTable(sheet.rows);
    if (!table.ok) throw new ToolError(`Could not read ${input.dataFile}: ${table.error}`);
    return { names: table.parsed.headers, records: table.parsed.rows };
  }
  const text = input.csv ?? readText(input.dataFile!, "data file");
  const table = parseCsv(text);
  if (!table.ok) throw new ToolError(`Could not read the merge data: ${table.error}`);
  return { names: table.parsed.headers, records: table.parsed.rows };
}

let schema: Schema | null = null;

/** Problems with the raw JSON against the published schema, as "path: problem". */
function schemaProblems(json: string): string[] {
  schema ??= JSON.parse(
    readFileSync(join(ROOT, "public/schema/label-document.v1.json"), "utf8"),
  ) as Schema;
  return checkSchema(schema, schema, JSON.parse(json) as unknown);
}

/* ------------------------------------------------------------------------ */

export interface CheckResult {
  ok: boolean;
  name: string;
  sizeId: string;
  orientation: string;
  dpi: number;
  widthPx: number;
  heightPx: number;
  elements: number;
  records?: number;
  columns?: readonly string[];
  /** Anything that makes the label wrong or unprintable. */
  errors: string[];
  /** Things that print, but maybe not as meant. */
  warnings: string[];
}

/**
 * Check a label (and its data): the import check, the published schema, and
 * every barcode for every record, as Print checks them.
 */
export async function validateLabel(input: LabelInput): Promise<CheckResult> {
  const { json, doc } = loadLabel(input);
  const data = await loadData(input);
  const errors = schemaProblems(json).map((problem) => `schema: ${problem}`);
  const warnings: string[] = [];

  if (data) {
    for (const problem of validateDataset(doc, data)) {
      errors.push(`record ${problem.row + 1}, element ${problem.elementId}: ${problem.message}`);
    }
    for (const name of missingNames(doc, data)) {
      warnings.push(`no column "${name}" in the data: that element shows its own text instead`);
    }
  } else {
    for (const problem of barcodeProblems(doc)) {
      errors.push(`element ${problem.elementId}: ${problem.message}`);
    }
  }
  for (const id of outOfBoundsIds(doc)) {
    warnings.push(`element ${id} is partly or wholly off the label`);
  }
  for (const el of doc.elements) {
    if (el.kind === "image" && !/^data:image\//i.test(el.src)) {
      errors.push(`element ${el.id}: images must be data: URIs`);
    }
  }

  const { widthPx, heightPx } = documentGeometry(doc);
  return {
    ok: errors.length === 0,
    name: doc.name,
    sizeId: doc.sizeId,
    orientation: doc.orientation,
    dpi: doc.dpi,
    widthPx,
    heightPx,
    elements: doc.elements.length,
    ...(data ? { records: data.records.length, columns: data.names } : {}),
    errors,
    warnings,
  };
}

/* ------------------------------------------------------------------------ */

export interface RenderInput extends LabelInput {
  format: RenderFormat;
  /** Where to write. Relative paths are from the current directory. */
  outFile: string;
  /** Replace a file that is already there. Off by default. */
  overwrite?: boolean;
  /** With merge data, only this record (1 = the first). */
  record?: number;
  /** The printer's resolution, 203 or 300: the label is converted to it as the editor does. */
  dpi?: number;
}

export interface RenderResult {
  ok: true;
  file: string;
  format: RenderFormat;
  bytes: number;
  labels: number;
  widthPx: number;
  heightPx: number;
  dpi: number;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** One label's raster as a file of `format`. */
async function encodeOne(doc: LabelDocument, raster: MonoRaster, format: RenderFormat) {
  switch (format) {
    case "png":
      return encodeMonoRasterAsPng(raster);
    case "pdf": {
      const sheet = documentSheet(doc);
      if (!sheet) return buildPdf(raster);
      // Sheet stock: a whole sheet of the label, as the editor's PDF export.
      const sheets = layOutSheets(
        Array.from({ length: slotsPerSheet(sheet) }, () => raster),
        sheet,
      ).map((page) => page.map(({ item, xIn, yIn }) => ({ raster: item, xIn, yIn })));
      return buildSheetPdf({ layout: sheet, sheets });
    }
    case "zpl":
      return encodeZpl(raster, DEFAULT_ZPL_SETTINGS);
    case "tspl":
      return encodeTspl(raster, DEFAULT_TSPL_SETTINGS);
    case "escpos":
      return encodeEscPos(raster, {
        ...DEFAULT_ESCPOS_SETTINGS,
        paperMm: doc.sizeId === "receipt58" ? 58 : 80,
      });
  }
}

function recordProblemsError(doc: LabelDocument, data: Dataset): void {
  const problems = validateDataset(doc, data);
  if (problems.length === 0) return;
  const first = problems[0]!;
  throw new ToolError(
    `${problems.length} barcode problem(s); nothing was written. Record ${first.row + 1}, element ${first.elementId}: ${first.message}`,
  );
}

/**
 * Render a label to a file: one label, or with merge data one label per
 * record (in one PDF, ZPL, TSPL or ESC/POS file, or a .zip of PNGs).
 * Refuses, writing nothing, if any barcode would print as nothing.
 */
export async function renderLabel(input: RenderInput): Promise<RenderResult> {
  if (!RENDER_FORMATS.includes(input.format)) {
    throw new ToolError(`"format" must be one of: ${RENDER_FORMATS.join(", ")}.`);
  }
  if (typeof input.outFile !== "string" || input.outFile === "") {
    throw new ToolError('"outFile" is required: the path to write.');
  }
  const out = isAbsolute(input.outFile) ? input.outFile : resolve(input.outFile);
  if (existsSync(out) && !input.overwrite) {
    throw new ToolError(`${out} already exists. Pass overwrite to replace it.`);
  }
  if (!existsSync(dirname(out))) throw new ToolError(`The folder ${dirname(out)} does not exist.`);

  const loaded = loadLabel(input);
  if (input.dpi !== undefined && !SUPPORTED_DPIS.includes(input.dpi)) {
    throw new ToolError(`"dpi" must be one of: ${SUPPORTED_DPIS.join(", ")}.`);
  }
  // As the editor does when the printer's resolution is set (sheet stock stays put).
  const doc =
    input.dpi === undefined
      ? loaded.doc
      : setDocumentDpi(loaded.doc, documentDpi(loaded.doc, input.dpi));
  let data = await loadData(input);
  if (input.record !== undefined) {
    if (!data) throw new ToolError('"record" needs merge data.');
    const row = data.records[input.record - 1];
    if (!Number.isInteger(input.record) || !row) {
      throw new ToolError(`"record" must be 1 to ${data.records.length}.`);
    }
    data = { ...data, records: [row] };
  }
  const rasterize = nodeRasterizer();
  const { widthPx, heightPx } = documentGeometry(doc);
  let bytes: Uint8Array;
  let labels = 1;

  if (!data || (input.record !== undefined && data.records.length === 1)) {
    const single = data ? resolveDocument(doc, data.records[0]!) : doc;
    const problems = barcodeProblems(single);
    if (problems.length > 0) {
      throw new ToolError(
        `A barcode would print as nothing; nothing was written. Element ${problems[0]!.elementId}: ${problems[0]!.message}`,
      );
    }
    bytes = await encodeOne(single, await rasterizeDocument(single, rasterize), input.format);
  } else {
    recordProblemsError(doc, data);
    labels = data.records.length;
    if (input.format === "png" && extname(out).toLowerCase() !== ".zip") {
      throw new ToolError(
        "With merge data, PNG output is a .zip of one PNG per label: give an outFile ending in .zip, or a record for one PNG.",
      );
    }
    if (input.format === "pdf" || input.format === "zpl" || input.format === "png") {
      const result = await renderMergeRun(doc, data, {
        format: input.format === "png" ? "png-zip" : input.format,
        rasterize,
        yieldToBrowser: async () => undefined,
      });
      if (!result.ok) recordProblemsError(doc, data);
      bytes = (result as { bytes: Uint8Array }).bytes;
    } else {
      // Each TSPL or ESC/POS job is complete, so a run is them end to end.
      const jobs: Uint8Array[] = [];
      for (const record of data.records) {
        const resolved = resolveDocument(doc, record);
        jobs.push(
          await encodeOne(resolved, await rasterizeDocument(resolved, rasterize), input.format),
        );
      }
      bytes = concat(jobs);
    }
  }

  writeFileSync(out, bytes);
  return {
    ok: true,
    file: out,
    format: input.format,
    bytes: bytes.length,
    labels,
    widthPx,
    heightPx,
    dpi: doc.dpi,
  };
}

/* ------------------------------------------------------------------------ */

export interface LinkInput extends LabelInput {
  /** The copy of the app to link to. Default https://nobslabels.com. */
  origin?: string;
  /** No compression. */
  plain?: boolean;
}

/** A dataset as CSV text, for a link: quoted where it has to be. */
function toCsv(data: Dataset): string {
  const cell = (value: string) =>
    /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  const rows = [
    data.names,
    ...data.records.map((record) => data.names.map((name) => record[name] ?? "")),
  ];
  return `${rows.map((row) => row.map(cell).join(",")).join("\n")}\n`;
}

/** A label link (docs/agents.md) that opens the label, and its data, in the editor. */
export async function makeLabelLink(
  input: LinkInput,
): Promise<{ ok: true; link: string; length: number }> {
  let base: URL;
  try {
    base = new URL(input.origin ?? "https://nobslabels.com");
  } catch {
    throw new ToolError(`"origin" is not a URL: ${input.origin}`);
  }
  if (base.protocol !== "https:" && base.protocol !== "http:") {
    throw new ToolError('"origin" must be an http(s) URL.');
  }
  const { json } = loadLabel(input);
  const data = await loadData(input);
  const compress = !input.plain;
  const minified = JSON.stringify(JSON.parse(json));
  const tooBig = (what: string, text: string) => {
    const size = new TextEncoder().encode(text).length;
    if (size > MAX_LINK_JSON_BYTES) {
      throw new ToolError(
        `The ${what} is ${size} bytes; a link carries at most ${MAX_LINK_JSON_BYTES}. Send it as a file instead.`,
      );
    }
  };
  tooBig("label", minified);
  let link = `${base.origin}/app#label=${await encodeLabelPayload(minified, compress)}`;
  if (data) {
    // CSV given as text goes as it is; a spreadsheet becomes CSV.
    const csv =
      input.csv ??
      (input.dataFile && /\.csv$/i.test(input.dataFile)
        ? readText(input.dataFile, "data file")
        : toCsv(data));
    tooBig("merge data", csv);
    link += `&data=${await encodeLabelPayload(csv, compress)}`;
  }
  return { ok: true, link, length: link.length };
}
