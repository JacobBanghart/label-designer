/**
 * PDF print transport.
 *
 * Builds a print-ready PDF from a MonoRaster and, in a browser, sends it to
 * the system print dialog via a hidden iframe. See src/transports/pdf/png.ts
 * for how the 1bpp raster is encoded into an embeddable image without any
 * resampling.
 */

import type { MonoRaster } from "../../core/raster.ts";
import { assertValidRaster } from "../../core/raster.ts";
import { DPI, inToPt } from "../../core/units.ts";
import type {
  PrintOptions,
  PrintResult,
  PrintRotation,
  PrintTransport,
  TransportCaps,
} from "../../core/transport.ts";

import { encodeMonoRasterAsPng } from "../../core/png.ts";
import { printInFrame } from "../printFrame.ts";

/**
 * Build a print-ready PDF from a MonoRaster.
 *
 * The page must be sized to the raster's exact physical dimensions
 * (widthPx / dpi inches, converted to points via inToPt) and the image placed
 * 1:1 filling the page. Any scaling resamples a 1-bit image into grey mush,
 * which is the whole failure mode this project exists to avoid.
 *
 * Rows are read via bytesPerRow(), not widthPx / 8 -- padding bits at the end
 * of each row must be ignored.
 */
export async function buildPdf(raster: MonoRaster, options?: PrintOptions): Promise<Uint8Array> {
  assertValidRaster(raster);

  const copies = options?.copies ?? 1;
  if (!Number.isFinite(copies) || copies < 1) {
    throw new Error(`buildPdf: invalid copies count: ${copies}`);
  }

  const pdfDoc = await createPdfDocument();
  const embeddedImage = await pdfDoc.embedPng(await encodeMonoRasterAsPng(raster));
  for (let i = 0; i < copies; i++) addRasterPage(pdfDoc, embeddedImage, raster);

  return pdfDoc.save();
}

type PdfDocument = Awaited<ReturnType<typeof createPdfDocument>>;
type PdfImage = Awaited<ReturnType<PdfDocument["embedPng"]>>;

async function createPdfDocument() {
  /*
   * Loaded on demand. pdf-lib (with its pako dependency) is about 40% of the
   * app's JavaScript, and only PDF export needs it -- printing goes through
   * HTML (see printRasterViaHtml), so first paint should not pay for it.
   */
  const { PDFDocument } = await import("pdf-lib");
  return PDFDocument.create();
}

/** One page at the raster's exact physical size, the image filling it 1:1. */
function addRasterPage(pdfDoc: PdfDocument, image: PdfImage, raster: MonoRaster): void {
  const widthPt = inToPt(raster.widthPx / raster.dpi);
  const heightPt = inToPt(raster.heightPx / raster.dpi);
  const page = pdfDoc.addPage([widthPt, heightPt]);
  page.drawImage(image, { x: 0, y: 0, width: widthPt, height: heightPt });
}

/** A PDF assembled one page at a time; see createPdfPages. */
export interface PdfPageBuilder {
  /** Append one page sized to `raster`'s exact physical dimensions. */
  addPage(raster: MonoRaster): Promise<void>;
  readonly pageCount: number;
  save(): Promise<Uint8Array>;
}

/**
 * A multi-page PDF, one page per raster, for exporting a merge run.
 *
 * Incremental rather than taking every raster at once, so a caller rendering a
 * long run can add each page as it is rendered, report progress, and stop
 * early, without holding the whole run in memory first. Each page follows the
 * same rules as buildPdf: exact physical size, image 1:1, no resampling.
 */
export async function createPdfPages(): Promise<PdfPageBuilder> {
  const pdfDoc = await createPdfDocument();
  return {
    async addPage(raster) {
      assertValidRaster(raster);
      const image = await pdfDoc.embedPng(await encodeMonoRasterAsPng(raster));
      addRasterPage(pdfDoc, image, raster);
    },
    get pageCount() {
      return pdfDoc.getPageCount();
    },
    save: () => pdfDoc.save(),
  };
}

/** What labelPageHtml lays out: one image per label, all the same stock. */
export interface LabelPageInput {
  /** PNG data URLs, one per distinct label. */
  images: readonly string[];
  /** The label's size in inches, before rotation. */
  widthIn: number;
  heightIn: number;
  copies: number;
  rotation: PrintRotation;
}

/**
 * The print document: one page per label copy, each page exactly the label's
 * physical size, the image filling it 1:1.
 *
 * Every rule here keeps the driver's output identical to the raster:
 *
 * - @page is the label's size with zero margin, so there is nothing to fit or
 *   scale. Zero margin also leaves no room for the browser's header and footer
 *   (date, title, URL), which Chrome prints in the margins.
 * - The image is sized in inches to match the page, and never smoothed: a
 *   smoothed 1-bit image arrives at the driver as grey and is re-dithered.
 * - Colour adjustment is off, so blacks are not lightened to save ink.
 *
 * On Windows the driver still has to be told the paper size (the checklist
 * says so); Chrome cannot add a size the driver does not offer.
 */
export function labelPageHtml(input: LabelPageInput): string {
  const { widthIn, heightIn, rotation } = input;
  const copies = Math.max(1, Math.round(input.copies));

  /*
   * A quarter turn swaps which way the page runs, so the @page size has to
   * swap with it -- otherwise the browser scales the content to fit a page
   * of the wrong shape, which is the failure this whole feature exists to
   * avoid.
   */
  const quarter = rotation === 90 || rotation === 270;
  const pageW = quarter ? heightIn : widthIn;
  const pageH = quarter ? widthIn : heightIn;

  // Copies are consecutive per label, matching what a printer does with a
  // copy count -- all of label 1, then all of label 2.
  const pages = input.images
    .flatMap((url) =>
      Array.from({ length: copies }, () => `<div class="page"><img src="${url}" alt=""></div>`),
    )
    .join("");

  return `<!doctype html><html><head><meta charset="utf-8"><title></title><style>
    @page { size: ${pageW}in ${pageH}in; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    .page {
      width: ${pageW}in;
      height: ${pageH}in;
      position: relative;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
    }
    .page:last-child { page-break-after: auto; break-after: auto; }
    .page img {
      position: absolute;
      left: 50%;
      top: 50%;
      width: ${widthIn}in;
      height: ${heightIn}in;
      /* Rotate about the centre so the artwork stays centred on the page
         whichever way it is turned. */
      transform: translate(-50%, -50%) rotate(${rotation}deg);
      /* Never smooth a 1-bit image; show the real dots. crisp-edges first,
         for browsers that lack pixelated. */
      image-rendering: crisp-edges;
      image-rendering: pixelated;
      /* Stop the browser lightening blacks to save ink. */
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  </style></head><body>${pages}</body></html>`;
}

/**
 * Print by loading an HTML page containing the label image into a same-origin
 * iframe, with an exact @page size (labelPageHtml).
 */
async function printRasterViaHtml(
  rasters: readonly MonoRaster[],
  options: PrintOptions,
): Promise<PrintResult> {
  const images: string[] = [];
  for (const raster of rasters) {
    const png = await encodeMonoRasterAsPng(raster);
    let binary = "";
    for (const byte of png) binary += String.fromCharCode(byte);
    images.push(`data:image/png;base64,${btoa(binary)}`);
  }

  // Every label in a merge run is the same stock, so one @page size covers
  // the document.
  const first = rasters[0]!;
  const html = labelPageHtml({
    images,
    widthIn: first.widthPx / first.dpi,
    heightIn: first.heightPx / first.dpi,
    copies: options.copies,
    rotation: options.rotation ?? 0,
  });

  return printInFrame(html, {
    isReady: (doc) => doc.querySelector(".page") !== null,
    // Wait for the image itself, not just the document: printing before it
    // decodes yields a blank page.
    beforePrint: (doc) => {
      const image = doc.querySelector("img");
      if (!image || image.complete) return Promise.resolve();
      return new Promise((resolve) =>
        image.addEventListener("load", () => resolve(), { once: true }),
      );
    },
  });
}

export const pdfTransport: PrintTransport = {
  id: "pdf",
  label: "Print dialog (PDF)",

  isAvailable(): Promise<boolean> {
    return Promise.resolve(true);
  },

  capabilities(): TransportCaps {
    return {
      dpi: DPI,
      maxWidthPx: null,
      usesSystemDialog: true,
    };
  },

  async print(raster: MonoRaster, options: PrintOptions): Promise<PrintResult> {
    try {
      return await printRasterViaHtml([raster], options);
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : String(err) };
    }
  },

  /*
   * One document, one dialog.
   *
   * Printing a merge run label by label would put a print dialog in front of
   * the user once per record, which for a hundred bins is unusable. Every page
   * goes into a single HTML document instead.
   */
  async printBatch(rasters, options): Promise<PrintResult> {
    try {
      return await printRasterViaHtml(rasters, options);
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : String(err) };
    }
  },
};
