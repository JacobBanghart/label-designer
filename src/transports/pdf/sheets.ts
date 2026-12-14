/**
 * Printing onto label sheets (Avery and the like) with an office printer.
 *
 * The same rule as single labels, scaled up to a page: every label image is
 * placed at its slot's exact physical position, sized in inches from its own
 * pixel count and DPI, on a page whose @page size is the sheet's paper with
 * zero margin. Nothing is scaled, so as long as the print dialog is set to
 * 100% ("Actual size"), each label lands on its die-cut.
 *
 * Also the alignment test sheet: the template's label outlines drawn as
 * vectors, for printing on plain paper and holding against a real sheet.
 */

import type { SheetLayout } from "../../core/label.ts";
import { encodeMonoRasterAsPng } from "../../core/png.ts";
import type { MonoRaster } from "../../core/raster.ts";
import { assertValidRaster } from "../../core/raster.ts";
import type { PrintResult } from "../../core/transport.ts";
import { inToPt } from "../../core/units.ts";
import { t } from "../../i18n/index.ts";
import { imagesDecoded, printInFrame } from "../printFrame.ts";

/** One label on a sheet: its image and its slot's top-left corner, in inches. */
export interface SheetLabel {
  raster: MonoRaster;
  xIn: number;
  yIn: number;
}

export interface SheetJob {
  layout: SheetLayout;
  /** Each sheet's labels. */
  sheets: readonly (readonly SheetLabel[])[];
}

/** What the alignment sheet draws: the template, named. */
export interface AlignmentSheet {
  layout: SheetLayout;
  name: string;
  widthIn: number;
  heightIn: number;
  cornerRadiusIn: number;
}

/** @page size for the sheet's paper. */
function pageSize(layout: SheetLayout): string {
  return layout.paper === "a4" ? "210mm 297mm" : "8.5in 11in";
}

/** Up to 4 decimals of an inch: well under a printer dot, and readable. */
function n(value: number): string {
  return String(Number(value.toFixed(4)));
}

function pageStyle(layout: SheetLayout): string {
  return `
    @page { size: ${pageSize(layout)}; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    .page {
      width: ${n(layout.pageWidthIn)}in;
      height: ${n(layout.pageHeightIn)}in;
      position: relative;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
    }
    .page:last-child { page-break-after: auto; break-after: auto; }
    .page img {
      position: absolute;
      image-rendering: pixelated;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }`;
}

async function dataUrl(raster: MonoRaster): Promise<string> {
  const png = await encodeMonoRasterAsPng(raster);
  let binary = "";
  for (const byte of png) binary += String.fromCharCode(byte);
  return `data:image/png;base64,${btoa(binary)}`;
}

/**
 * The print document for a run of sheets. Each distinct raster is encoded
 * once, however many copies of it the run places.
 */
export async function sheetHtml(job: SheetJob): Promise<string> {
  const urls = new Map<MonoRaster, string>();
  const pages: string[] = [];
  for (const sheet of job.sheets) {
    const images: string[] = [];
    for (const { raster, xIn, yIn } of sheet) {
      assertValidRaster(raster);
      let url = urls.get(raster);
      if (!url) {
        url = await dataUrl(raster);
        urls.set(raster, url);
      }
      const style =
        `left:${n(xIn)}in;top:${n(yIn)}in;` +
        `width:${n(raster.widthPx / raster.dpi)}in;height:${n(raster.heightPx / raster.dpi)}in`;
      images.push(`<img src="${url}" alt="" style="${style}">`);
    }
    pages.push(`<div class="page">${images.join("")}</div>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>${pageStyle(job.layout)}</style></head><body>${pages.join("")}</body></html>`;
}

/** Print a run of sheets through the system print dialog. */
/** Sheets mark each page with class "page", like single labels do. */
const SHEET_FRAME = {
  isReady: (doc: Document) => doc.querySelector(".page") !== null,
  beforePrint: imagesDecoded,
};

export async function printSheets(job: SheetJob): Promise<PrintResult> {
  if (job.sheets.length === 0) {
    return { ok: false, code: "nothing_to_print", message: t("print.transport.nothingToPrint") };
  }
  try {
    return await printInFrame(await sheetHtml(job), SHEET_FRAME);
  } catch (err) {
    return {
      ok: false,
      code: "dialog_failed",
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

/** The same run as a PDF: one page per sheet, each label at its slot, 1:1. */
export async function buildSheetPdf(job: SheetJob): Promise<Uint8Array> {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const embedded = new Map<MonoRaster, Awaited<ReturnType<typeof pdf.embedPng>>>();
  const pageW = inToPt(job.layout.pageWidthIn);
  const pageH = inToPt(job.layout.pageHeightIn);
  for (const sheet of job.sheets) {
    const page = pdf.addPage([pageW, pageH]);
    for (const { raster, xIn, yIn } of sheet) {
      assertValidRaster(raster);
      let image = embedded.get(raster);
      if (!image) {
        image = await pdf.embedPng(await encodeMonoRasterAsPng(raster));
        embedded.set(raster, image);
      }
      const width = inToPt(raster.widthPx / raster.dpi);
      const height = inToPt(raster.heightPx / raster.dpi);
      // PDF's origin is the bottom-left corner.
      page.drawImage(image, { x: inToPt(xIn), y: pageH - inToPt(yIn) - height, width, height });
    }
  }
  return pdf.save();
}

/**
 * The alignment test sheet: every label outline at its template position,
 * numbered, with a centre mark. The first label holds a ruler for checking
 * the printer did not scale the page, the second says what the sheet is.
 * Nothing is drawn outside the outlines, so it reads against a real sheet.
 * Vector, so it is exact at any printer resolution.
 */
export function alignmentSheetHtml(sheet: AlignmentSheet): string {
  const { layout, widthIn, heightIn } = sheet;
  const metric = layout.paper === "a4";
  const shapes: string[] = [];
  const mark = Math.min(0.12, widthIn / 6, heightIn / 6);
  const numberIn = Math.min(0.16, heightIn / 4);
  /** A font size that fits `chars` characters across a label. */
  const fit = (chars: number) => Math.min(0.11, heightIn / 6, (widthIn - 0.16) / (chars * 0.55));

  for (let row = 0; row < layout.rows; row++) {
    for (let column = 0; column < layout.columns; column++) {
      const index = row * layout.columns + column;
      const x = layout.leftIn + column * layout.pitchXIn;
      const y = layout.topIn + row * layout.pitchYIn;
      const cx = x + widthIn / 2;
      const cy = y + heightIn / 2;
      shapes.push(
        `<rect x="${n(x)}" y="${n(y)}" width="${n(widthIn)}" height="${n(heightIn)}" rx="${n(sheet.cornerRadiusIn)}"/>`,
        `<text x="${n(x + 0.06)}" y="${n(y + numberIn + 0.03)}" font-size="${n(numberIn)}">${index + 1}</text>`,
      );
      if (index === 0) {
        // 1 in or 25 mm, ticked in eighths or millimetres' fives.
        const lengthIn = metric ? 25 / 25.4 : 1;
        const ticks = metric ? 5 : 8;
        const left = cx - lengthIn / 2;
        const tick = Math.min(0.1, heightIn / 6);
        const path = Array.from({ length: ticks + 1 }, (_, i) => {
          const h = i === 0 || i === ticks ? tick : tick / 2;
          return `M${n(left + (lengthIn * i) / ticks)} ${n(cy)}v${n(-h)}`;
        }).join("");
        const size = fit(10);
        shapes.push(
          `<path class="ruler" d="M${n(left)} ${n(cy)}h${n(lengthIn)}${path}"/>`,
          `<text x="${n(cx)}" y="${n(cy + size * 1.3)}" font-size="${n(size)}" text-anchor="middle">${escapeXml(metric ? t("print.alignment.mm") : t("print.alignment.inch"))}</text>`,
        );
      } else if (index === 1) {
        const lines = [
          escapeXml(t("print.alignment.title", { name: sheet.name })),
          escapeXml(t("print.alignment.scale")),
        ];
        const size = fit(Math.max(...lines.map((line) => line.length)));
        lines.forEach((line, i) =>
          shapes.push(
            `<text x="${n(cx)}" y="${n(cy + size * (i * 1.3 - 0.2))}" font-size="${n(size)}" text-anchor="middle">${line}</text>`,
          ),
        );
      } else {
        shapes.push(
          `<path d="M${n(cx - mark)} ${n(cy)}h${n(2 * mark)}M${n(cx)} ${n(cy - mark)}v${n(2 * mark)}"/>`,
        );
      }
    }
  }

  const w = n(layout.pageWidthIn);
  const h = n(layout.pageHeightIn);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${pageStyle(layout)}
    svg { position: absolute; left: 0; top: 0; }
    rect, path { fill: none; stroke: #000; stroke-width: 0.01; }
    path.ruler { stroke-width: 0.012; }
    text { font-family: system-ui, sans-serif; fill: #000; }
  </style></head><body><div class="page"><svg width="${w}in" height="${h}in" viewBox="0 0 ${w} ${h}">${shapes.join("")}</svg></div></body></html>`;
}

export function printAlignmentSheet(sheet: AlignmentSheet): Promise<PrintResult> {
  return printInFrame(alignmentSheetHtml(sheet), SHEET_FRAME);
}

function escapeXml(text: string): string {
  return text.replace(/[<>&"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
}
