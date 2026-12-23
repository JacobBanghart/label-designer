/**
 * Turning a PDF (typically a shipping label bought elsewhere) into an image
 * element that fills the label.
 *
 * Two passes, so the result never needs resampling:
 *
 *   1. Render the page at a fixed survey resolution and find the label on it:
 *      the printed content's bounding box, or on a letter page that also
 *      prints instructions, a receipt or a second label, just the label
 *      (`labelBounds`).
 *   2. Decide whether turning it 90 degrees fits the label better, then render
 *      again at exactly the scale that makes the content fill the label in
 *      device pixels, cropped to the content.
 *
 * Pass 2 is why this re-renders instead of cropping pass 1's bitmap: a barcode
 * module that lands on whole device pixels scans, and one stretched from 300
 * DPI to 203 DPI may not. See "Barcode pixel alignment" in the project plan.
 *
 * pdf.js and the canvas are injected so tests can run this in Node against
 * @napi-rs/canvas; the browser entry point is `openPdfFile`.
 */

import type { ImageElement, LabelDocument } from "../core/document.ts";
import { documentGeometry } from "../core/label.ts";
import { nextId } from "./operations.ts";
import {
  fitContain,
  labelBounds,
  padRect,
  rotateRectClockwise,
  scaleRect,
  wantsRotation,
  type Rect,
} from "./pdfFit.ts";
import type { PdfPageSize } from "./pdfLabelSize.ts";

/** Survey resolution for finding the content. Fine enough for a 1px margin. */
const SURVEY_DPI = 150;
/** PDF user space is 72 units per inch. */
const PDF_UNITS_PER_INCH = 72;
/** Breathing room around the content, in PDF units (~1.4 mm). */
const PRINT_PAD = (8 / SURVEY_DPI) * PDF_UNITS_PER_INCH;

/** The parts of a canvas this module needs, satisfied by DOM and @napi-rs/canvas. */
export interface PdfCanvas {
  width: number;
  height: number;
  getContext(type: "2d"): {
    fillStyle: string | CanvasGradient | CanvasPattern;
    fillRect(x: number, y: number, w: number, h: number): void;
    getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray };
  } | null;
  toDataURL(type: "image/png"): string;
}

/** The slice of the pdf.js API used here, so tests can pass either build. */
export interface PdfJs {
  getDocument(params: {
    data: Uint8Array;
    isEvalSupported?: boolean;
    disableFontFace?: boolean;
  }): PdfLoadingTask;
}

/** pdf.js 6 tears a document down through its loading task, not the proxy. */
interface PdfLoadingTask {
  promise: Promise<PdfDocumentProxy>;
  destroy(): Promise<void>;
}

interface PdfDocumentProxy {
  numPages: number;
  getPage(n: number): Promise<PdfPageProxy>;
}

interface PdfViewport {
  width: number;
  height: number;
}

interface PdfPageProxy {
  getViewport(params: { scale: number; rotation?: number }): PdfViewport;
  render(params: {
    canvas: unknown;
    viewport: PdfViewport;
    transform?: number[];
    background?: string;
  }): { promise: Promise<void> };
}

export interface PdfRenderDeps {
  pdfjs: PdfJs;
  createCanvas(width: number, height: number): PdfCanvas;
}

export interface ImportedPdf {
  /** PNG data URI at exactly `widthPx` x `heightPx`. */
  src: string;
  widthPx: number;
  heightPx: number;
  /** Total pages in the file. */
  pageCount: number;
  /** Which page this is, from 1. */
  pageNumber: number;
  /** True when the content was turned 90 degrees to fit the label. */
  rotated: boolean;
}

/**
 * An open PDF, for rendering several of its pages -- the page picker's
 * thumbnails and then the chosen pages -- without parsing the file each time.
 * `close` must be called when done.
 */
export interface PdfSession {
  pageCount: number;
  /**
   * Render page `pageNumber` (from 1) cropped to its content and scaled to
   * fill a `labelWidthPx` x `labelHeightPx` label; null for a blank page.
   * With `wholePage`, the page keeps its margins instead of being cropped.
   */
  renderForLabel(
    pageNumber: number,
    labelWidthPx: number,
    labelHeightPx: number,
    wholePage?: boolean,
  ): Promise<ImportedPdf | null>;
  /** How big a page and the print on it are, for choosing its label; null for a blank page. */
  measure(pageNumber: number): Promise<PdfPageSize | null>;
  /** A preview of the whole page, no larger than `maxPx` either way, as a PNG data URI. */
  thumbnail(pageNumber: number, maxPx: number): Promise<string | null>;
  close(): Promise<void>;
}

/** Open a PDF, or null for a file pdf.js cannot read. */
export async function openPdf(data: Uint8Array, deps: PdfRenderDeps): Promise<PdfSession | null> {
  // isEvalSupported: false keeps pdf.js from compiling fonts with
  // new Function(), which the deployed CSP (script-src 'self') forbids.
  const task = deps.pdfjs.getDocument({ data, isEvalSupported: false });
  let pdf: PdfDocumentProxy;
  try {
    pdf = await task.promise;
  } catch {
    await task.destroy();
    return null;
  }
  // Kept, because a page is measured to choose its label and then rendered onto it.
  const surveys = new Map<number, Promise<Rect | null>>();
  const survey = (pageNumber: number, page: PdfPageProxy) => {
    const done = surveys.get(pageNumber) ?? surveyPage(page, deps);
    surveys.set(pageNumber, done);
    return done;
  };
  return {
    pageCount: pdf.numPages,
    measure: async (pageNumber) => {
      try {
        const page = await pdf.getPage(pageNumber);
        const print = await survey(pageNumber, page);
        if (!print) return null;
        const { width, height } = page.getViewport({ scale: 1 });
        return {
          page: { widthIn: width / PDF_UNITS_PER_INCH, heightIn: height / PDF_UNITS_PER_INCH },
          print: {
            widthIn: (print.x1 - print.x0) / PDF_UNITS_PER_INCH,
            heightIn: (print.y1 - print.y0) / PDF_UNITS_PER_INCH,
          },
        };
      } catch {
        return null;
      }
    },
    renderForLabel: async (pageNumber, labelWidthPx, labelHeightPx, wholePage = false) => {
      try {
        const page = await pdf.getPage(pageNumber);
        const print = await survey(pageNumber, page);
        if (!print) return null;
        const natural = page.getViewport({ scale: 1 });
        const bounds = wholePage
          ? { x0: 0, y0: 0, x1: natural.width, y1: natural.height }
          : padRect(print, PRINT_PAD, natural.width, natural.height);
        const rendered = await renderPage(page, bounds, labelWidthPx, labelHeightPx, deps);
        return rendered && { ...rendered, pageCount: pdf.numPages, pageNumber };
      } catch {
        return null;
      }
    },
    thumbnail: async (pageNumber, maxPx) => {
      try {
        const page = await pdf.getPage(pageNumber);
        const natural = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: maxPx / Math.max(natural.width, natural.height),
        });
        const canvas = deps.createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, viewport, background: "#ffffff" }).promise;
        return canvas.toDataURL("image/png");
      } catch {
        return null;
      }
    },
    close: () => task.destroy(),
  };
}

/**
 * Render one page of a PDF (page 1 by default) to fill a `labelWidthPx` x
 * `labelHeightPx` label.
 *
 * Returns null for a file pdf.js cannot open or a blank page -- the caller
 * shows a message rather than a stack trace.
 */
export async function renderPdfForLabel(
  data: Uint8Array,
  labelWidthPx: number,
  labelHeightPx: number,
  deps: PdfRenderDeps,
  pageNumber = 1,
): Promise<ImportedPdf | null> {
  const session = await openPdf(data, deps);
  if (!session) return null;
  try {
    return await session.renderForLabel(pageNumber, labelWidthPx, labelHeightPx);
  } finally {
    await session.close();
  }
}

/** Pass 1 (see the top of this file): where the content is, in PDF units; null when blank. */
async function surveyPage(page: PdfPageProxy, deps: PdfRenderDeps): Promise<Rect | null> {
  const surveyScale = SURVEY_DPI / PDF_UNITS_PER_INCH;
  const survey = page.getViewport({ scale: surveyScale });
  const surveyWidth = Math.ceil(survey.width);
  const surveyHeight = Math.ceil(survey.height);
  const surveyCanvas = deps.createCanvas(surveyWidth, surveyHeight);
  const surveyCtx = surveyCanvas.getContext("2d");
  if (!surveyCtx) return null;
  surveyCtx.fillStyle = "#ffffff";
  surveyCtx.fillRect(0, 0, surveyWidth, surveyHeight);
  await page.render({ canvas: surveyCanvas, viewport: survey, background: "#ffffff" }).promise;

  const found = labelBounds(
    surveyCtx.getImageData(0, 0, surveyWidth, surveyHeight).data,
    surveyWidth,
    surveyHeight,
    SURVEY_DPI,
  );
  return found && scaleRect(found, 1 / surveyScale);
}

/** Pass 2: render `bounds` of the page, in PDF units, to fill the label. */
async function renderPage(
  page: PdfPageProxy,
  bounds: Rect,
  labelWidthPx: number,
  labelHeightPx: number,
  deps: PdfRenderDeps,
): Promise<Omit<ImportedPdf, "pageCount" | "pageNumber"> | null> {
  // Orientation: turn only when it makes the content meaningfully bigger.
  const pageHeight = page.getViewport({ scale: 1 }).height;
  const contentW = bounds.x1 - bounds.x0;
  const contentH = bounds.y1 - bounds.y0;
  const rotated = wantsRotation(contentW, contentH, labelWidthPx, labelHeightPx);
  const oriented = rotated ? rotateRectClockwise(bounds, pageHeight) : bounds;
  const orientedW = oriented.x1 - oriented.x0;
  const orientedH = oriented.y1 - oriented.y0;

  // Render at the exact scale that fills the label, cropped.
  const target = fitContain(orientedW, orientedH, labelWidthPx, labelHeightPx);
  const scale = target.width / orientedW;
  const viewport = page.getViewport({ scale, rotation: rotated ? 90 : 0 });
  const canvas = deps.createCanvas(target.width, target.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, target.width, target.height);
  await page.render({
    canvas,
    viewport,
    // Applied in device space before the viewport transform: shifts the
    // crop's top-left corner to the canvas origin.
    transform: [1, 0, 0, 1, -oriented.x0 * scale, -oriented.y0 * scale],
    background: "#ffffff",
  }).promise;

  return {
    src: canvas.toDataURL("image/png"),
    widthPx: target.width,
    heightPx: target.height,
    rotated,
  };
}

/** Whether a file looks like a PDF, by type or, failing that, by name. */
export function isPdfFile(file: { type: string; name: string }): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

/**
 * Browser entry point: load pdf.js on demand and open the file with DOM
 * canvases. Render pages against the label with `labelSizePx`.
 *
 * pdf.js is several hundred KB, so it is imported only when someone actually
 * drops a PDF, keeping it out of the main bundle.
 */
export async function openPdfFile(file: File): Promise<PdfSession | null> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const data = new Uint8Array(await file.arrayBuffer());
  return openPdf(data, {
    pdfjs: pdfjs as unknown as PdfJs,
    createCanvas: (width, height) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      return canvas;
    },
  });
}

/** The label's size in device pixels, which a PDF page is rendered to fill. */
export function labelSizePx(doc: LabelDocument): { widthPx: number; heightPx: number } {
  const geometry = documentGeometry(doc);
  return { widthPx: geometry.widthPx, heightPx: geometry.heightPx };
}

/**
 * Place an imported PDF on the label, centred and filling it.
 *
 * Unlike a photo (placed at 60% for the user to arrange), a PDF is almost
 * always a finished label, so it takes the whole label at 1:1 device pixels.
 */
export function createPdfElement(doc: LabelDocument, imported: ImportedPdf): ImageElement {
  const geometry = documentGeometry(doc);
  return {
    id: nextId("image"),
    kind: "image",
    x: Math.round((geometry.widthPx - imported.widthPx) / 2),
    y: Math.round((geometry.heightPx - imported.heightPx) / 2),
    widthPx: imported.widthPx,
    heightPx: imported.heightPx,
    rotation: 0,
    src: imported.src,
    // Label PDFs are text, barcodes and rules: line art, so a hard threshold.
    halftone: "threshold",
    threshold: 128,
    invert: false,
  };
}
