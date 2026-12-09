/**
 * Exporting a whole merge run: every record as a page of one PDF (on sheet
 * stock, laid out across sheets instead), one PNG each inside a zip, or one
 * .zpl file.
 *
 * The run is the same one Print sends: the same records in the same order,
 * resolved with resolveDocument and refused up front by validateDataset when
 * any record has a barcode that will not encode. A file of labels with gaps in
 * it is worse than no file, exactly as half a printed run is.
 *
 * Records are rendered one at a time with a yield to the browser between them,
 * so a long run reports progress, can be cancelled, and never freezes the page.
 */

import type { LabelDocument } from "../core/document.ts";
import {
  boundNames,
  lookup,
  resolveDocument,
  validateDataset,
  type Dataset,
  type MergeRecord,
  type RecordProblem,
} from "../core/merge.ts";
import { encodeMonoRasterAsPng } from "../core/png.ts";
import { buildZip, type ZipEntry } from "../core/zip.ts";
import { DEFAULT_ZPL_SETTINGS, encodeZpl, type ZplSettings } from "../core/zpl.ts";
import { rasterizeDocument, type RasterizeOptions } from "../raster/index.ts";
import { documentSheet } from "../core/label.ts";
import { t } from "../i18n/index.ts";
import type { MonoRaster } from "../core/raster.ts";
import { createPdfPages } from "../transports/pdf/index.ts";
import { buildSheetPdf } from "../transports/pdf/sheets.ts";
import { layOutSheets } from "./sheetLayout.ts";
import { fileStem, ZPL_MIME } from "./exporters.ts";

/** One PDF, a zip of PNGs, or one .zpl file holding every label in turn. */
export type MergeExportFormat = "pdf" | "png-zip" | "zpl";

export type MergeExportProgress =
  | { phase: "rendering"; /** Records finished so far. */ done: number; total: number }
  | { phase: "saving"; total: number };

export interface MergeExportOptions {
  format: MergeExportFormat;
  /** Column the PNG file names come from; null or absent numbers them. */
  nameColumn?: string | null;
  onProgress?: (progress: MergeExportProgress) => void;
  /** Aborting stops the run between records with an AbortError. */
  signal?: AbortSignal;
  /** Injected in Node tests. */
  rasterize?: RasterizeOptions;
  /**
   * Only these records (indices into the dataset), e.g. the valid ones when the
   * user chose to skip rows whose barcode will not encode. PNG files keep the
   * names they would have in the full run, so record 7 is still ...-007.png.
   */
  rows?: readonly number[];
  /** Hands control back to the browser between records. */
  yieldToBrowser?: () => Promise<void>;
  /** Timestamp for zip entries; defaults to now. */
  now?: Date;
  /**
   * Settings for the "zpl" format: darkness, speed, offset, and copies, which
   * every record's label gets as its own ^PQ, as a USB print of the run would.
   */
  zpl?: ZplSettings;
}

export type MergeExportResult =
  | { ok: true; bytes: Uint8Array; filename: string; mimeType: string; count: number }
  | { ok: false; problems: RecordProblem[] };

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** "all 20 records", or "1 record" -- for menu labels and messages. */
export function recordCountLabel(count: number): string {
  return t("data.export.recordCount", { count });
}

/**
 * A file name stem that is safe on every common filesystem: ASCII letters,
 * digits, dot, dash and underscore only, no leading or trailing dots, not a
 * reserved Windows device name, and short enough to leave room for a suffix.
 * Returns "" when nothing usable is left.
 */
export function safeFileStem(value: string): string {
  let stem = value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80)
    .replace(/[-.]+$/g, "");
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem)) stem = `_${stem}`;
  return stem;
}

/**
 * One PNG file name per record, unique within the archive.
 *
 * From `column` when given, falling back to the record number for a blank or
 * unusable value; from the record number alone otherwise. Collisions get -2,
 * -3... compared case-insensitively, because macOS and Windows would otherwise
 * overwrite one file with the next on extraction.
 */
export function recordFileNames(
  records: readonly MergeRecord[],
  column: string | null,
  stem: string,
): string[] {
  const width = Math.max(3, String(records.length).length);
  const taken = new Set<string>();
  return records.map((record, i) => {
    const numbered = `${stem}-${String(i + 1).padStart(width, "0")}`;
    const base = (column !== null && safeFileStem(lookup(record, column) ?? "")) || numbered;
    let name = base;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base}-${n}`;
    taken.add(name.toLowerCase());
    return `${name}.png`;
  });
}

/**
 * The column to name PNGs by unless the user picks another: the first variable
 * the design actually uses, since that is usually what tells labels apart.
 */
export function defaultNameColumn(doc: LabelDocument, dataset: Dataset): string | null {
  const columns = new Map(dataset.names.map((name) => [name.trim().toLowerCase(), name]));
  for (const name of boundNames(doc)) {
    const column = columns.get(name.trim().toLowerCase());
    if (column !== undefined) return column;
  }
  return null;
}

/**
 * Render every record of `dataset` into one file.
 *
 * Validates first and renders nothing when any record would not print. Throws
 * an AbortError if `signal` is aborted part way.
 */
export async function renderMergeRun(
  doc: LabelDocument,
  dataset: Dataset,
  options: MergeExportOptions,
): Promise<MergeExportResult> {
  const rows = options.rows ?? dataset.records.map((_, i) => i);
  const records = rows.map((row) => dataset.records[row]!).filter(Boolean);
  const problems = validateDataset(doc, { ...dataset, records }).map((p) => ({
    ...p,
    row: rows[p.row]!,
  }));
  if (problems.length > 0) return { ok: false, problems };

  const total = records.length;
  if (total === 0) throw new Error(t("data.export.noRecords"));

  const pause = options.yieldToBrowser ?? nextTask;
  const signal = options.signal;
  const report = options.onProgress ?? (() => {});
  const stem = fileStem(doc);

  // Sheet stock: the run laid out on sheets, from the first position.
  const sheet = options.format === "pdf" ? documentSheet(doc) : null;
  const sheetLabels: MonoRaster[] = [];
  const pdf = options.format === "pdf" && !sheet ? await createPdfPages() : null;
  const allNames =
    options.format === "png-zip"
      ? recordFileNames(dataset.records, options.nameColumn ?? null, stem)
      : [];
  const names = rows.map((row) => allNames[row]!);
  const entries: ZipEntry[] = [];
  // Each label is a complete ^XA..^XZ format, so a run is them end to end.
  const zplLabels: Uint8Array[] = [];
  const zplSettings = options.zpl ?? DEFAULT_ZPL_SETTINGS;

  for (const [i, record] of records.entries()) {
    signal?.throwIfAborted();
    report({ phase: "rendering", done: i, total });
    await pause();
    signal?.throwIfAborted();

    const raster = await rasterizeDocument(resolveDocument(doc, record), options.rasterize);
    if (sheet) sheetLabels.push(raster);
    else if (pdf) await pdf.addPage(raster);
    else if (options.format === "zpl") zplLabels.push(encodeZpl(raster, zplSettings));
    else entries.push({ name: names[i]!, data: await encodeMonoRasterAsPng(raster) });
  }

  report({ phase: "saving", total });
  await pause();
  signal?.throwIfAborted();

  const filename = `${stem}-${total}-labels`;
  if (sheet) {
    const sheets = layOutSheets(sheetLabels, sheet).map((page) =>
      page.map(({ item, xIn, yIn }) => ({ raster: item, xIn, yIn })),
    );
    return {
      ok: true,
      bytes: await buildSheetPdf({ layout: sheet, sheets }),
      filename: `${filename}.pdf`,
      mimeType: "application/pdf",
      count: total,
    };
  }
  if (pdf) {
    return {
      ok: true,
      bytes: await pdf.save(),
      filename: `${filename}.pdf`,
      mimeType: "application/pdf",
      count: total,
    };
  }
  if (options.format === "zpl") {
    return {
      ok: true,
      bytes: concat(zplLabels),
      filename: `${filename}.zpl`,
      mimeType: ZPL_MIME,
      count: total,
    };
  }
  return {
    ok: true,
    bytes: buildZip(entries, options.now),
    filename: `${filename}.zip`,
    mimeType: "application/zip",
    count: total,
  };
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
