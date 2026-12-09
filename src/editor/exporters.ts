/**
 * Exporting a label as something you can use elsewhere.
 *
 * "Export" used to mean JSON, which is a backup and interchange format -- not
 * what someone means when they want to hand a label to a colleague or archive
 * what they printed. PDF and PNG are the artifacts; JSON is the save file.
 *
 * All of them go through the same rasterizer as printing, so an exported file is
 * the same 1-bit output the printer receives, not a prettier approximation.
 */

import type { LabelDocument } from "../core/document.ts";
import { encodeMonoRasterAsPng } from "../core/png.ts";
import { encodeZpl, type ZplSettings } from "../core/zpl.ts";
import { rasterizeDocument, type RasterizeOptions } from "../raster/index.ts";
import { documentSheet } from "../core/label.ts";
import { buildPdf } from "../transports/pdf/index.ts";
import { buildSheetPdf } from "../transports/pdf/sheets.ts";
import { layOutSheets, slotsPerSheet } from "./sheetLayout.ts";

/** Filesystem-safe stem derived from the label's name. */
export function fileStem(doc: LabelDocument): string {
  const cleaned = doc.name
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase();
  return cleaned || "label";
}

export function download(bytes: Uint8Array | string, filename: string, type: string): void {
  // Copy into a plain ArrayBuffer: a Uint8Array over a SharedArrayBuffer is not
  // a valid BlobPart, and TypeScript cannot rule that out from the type alone.
  const part: BlobPart = typeof bytes === "string" ? bytes : new Uint8Array(bytes).slice().buffer;
  const url = URL.createObjectURL(new Blob([part], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * A print-ready PDF, page sized to the label's exact physical dimensions.
 *
 * The same bytes the print button sends, so what you archive is what you
 * printed. For sheet stock, a full sheet with the label in every position.
 */
export async function exportPdf(doc: LabelDocument): Promise<void> {
  const raster = await rasterizeDocument(doc);
  const sheet = documentSheet(doc);
  if (sheet) {
    // Sheet stock: a whole sheet of the label, each copy on its die-cut.
    const sheets = layOutSheets(
      Array.from({ length: slotsPerSheet(sheet) }, () => raster),
      sheet,
    ).map((page) => page.map(({ item, xIn, yIn }) => ({ raster: item, xIn, yIn })));
    const bytes = await buildSheetPdf({ layout: sheet, sheets });
    download(bytes, `${fileStem(doc)}-sheet.pdf`, "application/pdf");
    return;
  }
  const bytes = await buildPdf(raster, { copies: 1 });
  download(bytes, `${fileStem(doc)}.pdf`, "application/pdf");
}

/**
 * A 1-bit PNG at the label's native resolution.
 *
 * Native resolution rather than something larger: upscaling would invent detail
 * the printer cannot produce, and the point of this file is to be an honest
 * record of the output.
 */
export async function exportPng(doc: LabelDocument): Promise<void> {
  const raster = await rasterizeDocument(doc);
  const bytes = await encodeMonoRasterAsPng(raster);
  download(bytes, `${fileStem(doc)}.png`, "image/png");
}

/** The MIME type a .zpl file is saved with: plain ASCII text. */
export const ZPL_MIME = "text/plain";

/**
 * The label as ZPL, for Zebra printers and the many that emulate them: the
 * same ^GFA bitmap USB printing sends, with the printer's darkness, speed,
 * orientation and offset, and `settings.copies` as the ^PQ quantity, as USB
 * printing sends it. For sending with a printer's own utility, a print
 * server, or `lp -o raw`.
 */
export async function exportZpl(doc: LabelDocument, settings: ZplSettings): Promise<void> {
  download(await zplFile(doc, settings), `${fileStem(doc)}.zpl`, ZPL_MIME);
}

/** The bytes of a .zpl export. `rasterize` is injected in Node tests. */
export async function zplFile(
  doc: LabelDocument,
  settings: ZplSettings,
  rasterize?: RasterizeOptions,
): Promise<Uint8Array> {
  const raster = await rasterizeDocument(doc, rasterize);
  return encodeZpl(raster, settings);
}

/** The design itself, for re-importing or committing to a repo. */
export function exportJson(doc: LabelDocument): void {
  download(JSON.stringify(doc, null, 2), `${fileStem(doc)}.json`, "application/json");
}
