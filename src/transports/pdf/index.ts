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
  PrintTransport,
  TransportCaps,
} from "../../core/transport.ts";

import { encodeMonoRasterAsPng } from "../../core/png.ts";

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

/** Open `bytes` (a PDF) in a hidden iframe and trigger the browser print dialog. */
/**
 * Print by loading an HTML page containing the label image into a same-origin
 * iframe, with an exact @page size.
 *
 * The obvious approach -- put the PDF in an iframe and call print() -- does not
 * work in Chrome. PDFs are rendered by the PDFium plugin, which does not
 * reliably expose print() to the parent frame, and a zero-size hidden iframe
 * may never load the plugin at all, so onload never fires and nothing happens
 * with no error. That silent failure is what this replaces.
 *
 * HTML avoids the plugin entirely. Geometry is preserved by setting @page to the
 * label's exact physical size with zero margin, and sizing the image in inches
 * to match, so there is nothing for the browser to scale.
 */
function printRasterViaHtml(
  rasters: readonly MonoRaster[],
  options: PrintOptions,
): Promise<PrintResult> {
  return new Promise((resolve) => {
    if (typeof document === "undefined" || typeof window === "undefined") {
      resolve({ ok: false, message: "No browser environment available to print in." });
      return;
    }

    void (async () => {
      try {
        const dataUrls: string[] = [];
        for (const raster of rasters) {
          const png = await encodeMonoRasterAsPng(raster);
          let binary = "";
          for (const byte of png) binary += String.fromCharCode(byte);
          dataUrls.push(`data:image/png;base64,${btoa(binary)}`);
        }

        // Every label in a merge run is the same stock, so one @page size
        // covers the document.
        const first = rasters[0]!;
        const widthIn = first.widthPx / first.dpi;
        const heightIn = first.heightPx / first.dpi;
        const copies = Math.max(1, Math.round(options.copies));
        const rotation = options.rotation ?? 0;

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
        const pages = dataUrls
          .flatMap((url) =>
            Array.from(
              { length: copies },
              () => `<div class="page"><img src="${url}" alt=""></div>`,
            ),
          )
          .join("");

        const html = `<!doctype html><html><head><meta charset="utf-8"><style>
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
            /* Never smooth a 1-bit image; show the real dots. */
            image-rendering: pixelated;
            /* Stop the browser lightening blacks to save ink. */
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        </style></head><body>${pages}</body></html>`;

        const iframe = document.createElement("iframe");
        // Not display:none and not 0x0: some browsers skip layout and loading
        // entirely for those, which is half of why the old version failed.
        iframe.setAttribute("aria-hidden", "true");
        iframe.style.position = "fixed";
        iframe.style.left = "-10000px";
        iframe.style.top = "0";
        iframe.style.width = "1px";
        iframe.style.height = "1px";
        iframe.style.opacity = "0";
        iframe.style.border = "0";

        let settled = false;
        const finish = (result: PrintResult) => {
          if (settled) return;
          settled = true;
          // Leave the iframe alive briefly: removing it while the dialog is
          // open cancels the job in some browsers.
          setTimeout(() => iframe.remove(), 60_000);
          resolve(result);
        };

        let printing = false;
        iframe.onload = () => {
          const contentWindow = iframe.contentWindow;
          if (!contentWindow) {
            finish({ ok: false, message: "Print frame has no content window." });
            return;
          }
          /*
           * Only the label pages, and only once. An iframe attached before its
           * content loads about:blank first and fires load for that too:
           * printing it opened a blank print dialog, and the real one only
           * appeared after that was cancelled.
           */
          if (printing || !contentWindow.document.querySelector(".page")) return;
          printing = true;
          // Wait for the image itself, not just the document: printing before
          // it decodes yields a blank page.
          const image = contentWindow.document.querySelector("img");
          const go = () => {
            try {
              contentWindow.focus();
              contentWindow.print();
              finish({ ok: true });
            } catch (err) {
              finish({
                ok: false,
                message: err instanceof Error ? err.message : "Could not open the print dialog.",
              });
            }
          };
          if (image && !image.complete) image.addEventListener("load", go, { once: true });
          else go();
        };

        // Content first, then attach, so the frame's first load is the label.
        iframe.srcdoc = html;
        document.body.appendChild(iframe);

        // If onload never fires, say so rather than appearing to succeed.
        setTimeout(
          () =>
            finish({ ok: false, message: "The print frame did not load. Try exporting a PDF." }),
          15_000,
        );
      } catch (err) {
        resolve({ ok: false, message: err instanceof Error ? err.message : String(err) });
      }
    })();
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
