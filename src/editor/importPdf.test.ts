/**
 * End to end through real pdf.js: PDFs are built with pdf-lib, rendered in Node
 * against @napi-rs/canvas, and the resulting PNG is decoded and inspected.
 */

import { beforeAll, describe, expect, it } from "vite-plus/test";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { PDFDocument, rgb } from "pdf-lib";

import { contentBounds } from "./pdfFit.ts";
import { isPdfFile, openPdf, renderPdfForLabel, type PdfCanvas, type PdfJs } from "./importPdf.ts";

/** 4x6in portrait at 203 DPI. */
const LABEL_W = 812;
const LABEL_H = 1218;
const PT = 72;

let pdfjs: PdfJs;

beforeAll(async () => {
  const mod = await import("pdfjs-dist/legacy/build/pdf.mjs");
  mod.GlobalWorkerOptions.workerSrc = import.meta.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs");
  pdfjs = mod as unknown as PdfJs;
});

const deps = () => ({
  pdfjs,
  createCanvas: (width: number, height: number) =>
    createCanvas(width, height) as unknown as PdfCanvas,
});

/**
 * A page with a black frame at (x, y, w, h) in inches from the page's top-left,
 * and a solid marker square in the frame's top-left corner, so a test can tell
 * which way the content was turned.
 */
async function framePdf(
  pageWIn: number,
  pageHIn: number,
  frame: { x: number; y: number; w: number; h: number },
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([pageWIn * PT, pageHIn * PT]);
  // pdf-lib's origin is bottom-left; convert from top-left inches.
  const left = frame.x * PT;
  const bottom = (pageHIn - frame.y - frame.h) * PT;
  page.drawRectangle({
    x: left,
    y: bottom,
    width: frame.w * PT,
    height: frame.h * PT,
    borderColor: rgb(0, 0, 0),
    borderWidth: 4,
  });
  const marker = 0.5 * PT;
  page.drawRectangle({
    x: left,
    y: bottom + frame.h * PT - marker,
    width: marker,
    height: marker,
    color: rgb(0, 0, 0),
  });
  return pdf.save();
}

/** Decode a PNG data URI back into RGBA for inspection. */
async function pixels(src: string, width: number, height: number) {
  const image = await loadImage(src);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, width, height).data;
  const dark = (x: number, y: number) => data[(y * width + x) * 4] < 128;
  return { data, dark };
}

describe("renderPdfForLabel", () => {
  it("fills a portrait label from a matching 4x6 page", async () => {
    const pdf = await framePdf(4, 6, { x: 0.25, y: 0.25, w: 3.5, h: 5.5 });

    const result = await renderPdfForLabel(pdf, LABEL_W, LABEL_H, deps());

    expect(result).not.toBeNull();
    expect(result!.rotated).toBe(false);
    expect(result!.pageCount).toBe(1);
    // Fills the label on its limiting side, never exceeding it.
    expect(result!.widthPx === LABEL_W || result!.heightPx === LABEL_H).toBe(true);
    expect(result!.widthPx).toBeLessThanOrEqual(LABEL_W);
    expect(result!.heightPx).toBeLessThanOrEqual(LABEL_H);
  });

  it("crops a label out of a letter page and turns it to portrait", async () => {
    // The common carrier layout: a landscape 6x4 label in the top half of a
    // letter page, the rest blank.
    const pdf = await framePdf(8.5, 11, { x: 1, y: 0.5, w: 6, h: 4 });

    const result = await renderPdfForLabel(pdf, LABEL_W, LABEL_H, deps());

    expect(result).not.toBeNull();
    expect(result!.rotated).toBe(true);
    const { widthPx, heightPx } = result!;
    expect(heightPx).toBeGreaterThan(widthPx);
    expect(heightPx / widthPx).toBeCloseTo(6 / 4, 1);

    const { data, dark } = await pixels(result!.src, widthPx, heightPx);

    // The crop is tight: the frame reaches to within the padding of every
    // edge. A wrong crop offset would push it off one side.
    const bounds = contentBounds(data, widthPx, heightPx)!;
    const margin = Math.round(widthPx * 0.05);
    expect(bounds.x0).toBeLessThan(margin);
    expect(bounds.y0).toBeLessThan(margin);
    expect(bounds.x1).toBeGreaterThan(widthPx - margin);
    expect(bounds.y1).toBeGreaterThan(heightPx - margin);

    // Turned clockwise: the frame's top-left marker is now top-right.
    const inset = Math.round(widthPx * 0.08);
    expect(dark(widthPx - inset, inset)).toBe(true);
    expect(dark(inset, inset)).toBe(false);
  });

  it("returns null for a blank page", async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage([4 * PT, 6 * PT]);

    expect(await renderPdfForLabel(await pdf.save(), LABEL_W, LABEL_H, deps())).toBeNull();
  });

  it("returns null for bytes that are not a PDF", async () => {
    const junk = new TextEncoder().encode("not a pdf at all");

    expect(await renderPdfForLabel(junk, LABEL_W, LABEL_H, deps())).toBeNull();
  });

  it("imports page 1 and reports the page count", async () => {
    const pdf = await PDFDocument.load(await framePdf(4, 6, { x: 0.5, y: 0.5, w: 3, h: 5 }));
    pdf.addPage([4 * PT, 6 * PT]);

    const result = await renderPdfForLabel(await pdf.save(), LABEL_W, LABEL_H, deps());

    expect(result?.pageCount).toBe(2);
  });
});

describe("isPdfFile", () => {
  it("accepts the PDF MIME type or a .pdf name", () => {
    expect(isPdfFile({ type: "application/pdf", name: "label" })).toBe(true);
    // Some drag sources report an empty type.
    expect(isPdfFile({ type: "", name: "Label.PDF" })).toBe(true);
    expect(isPdfFile({ type: "image/png", name: "label.png" })).toBe(false);
  });
});

describe("openPdf", () => {
  it("renders any page, and thumbnails, from one open file", async () => {
    // Page 1 tall content, page 2 a wide frame that has to turn for a 4x6.
    const pdf = await PDFDocument.load(await framePdf(4, 6, { x: 0.5, y: 0.5, w: 3, h: 5 }));
    const second = await PDFDocument.load(
      await framePdf(6, 4, { x: 0.25, y: 0.25, w: 5.5, h: 3.5 }),
    );
    const [copied] = await pdf.copyPages(second, [0]);
    pdf.addPage(copied);

    const session = await openPdf(await pdf.save(), deps());
    expect(session?.pageCount).toBe(2);
    try {
      const one = await session!.renderForLabel(1, LABEL_W, LABEL_H);
      const two = await session!.renderForLabel(2, LABEL_W, LABEL_H);
      expect(one).toMatchObject({ pageNumber: 1, pageCount: 2, rotated: false });
      // Each page is cropped and turned on its own.
      expect(two).toMatchObject({ pageNumber: 2, pageCount: 2, rotated: true });

      const thumb = await session!.thumbnail(2, 120);
      const image = await loadImage(thumb!);
      expect(Math.max(image.width, image.height)).toBe(120);
      expect(image.width).toBeGreaterThan(image.height);
    } finally {
      await session!.close();
    }
  });

  it("renders a chosen page through renderPdfForLabel", async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage([4 * PT, 6 * PT]);
    const framed = await PDFDocument.load(await framePdf(4, 6, { x: 0.5, y: 0.5, w: 3, h: 5 }));
    const [copied] = await pdf.copyPages(framed, [0]);
    pdf.addPage(copied);
    const bytes = await pdf.save();

    // Page 1 is blank; page 2 has the label. (Copies: pdf.js takes the buffer.)
    expect(await renderPdfForLabel(bytes.slice(), LABEL_W, LABEL_H, deps())).toBeNull();
    expect(await renderPdfForLabel(bytes.slice(), LABEL_W, LABEL_H, deps(), 2)).toMatchObject({
      pageNumber: 2,
    });
  });

  it("is null for bytes that are not a PDF", async () => {
    expect(await openPdf(new TextEncoder().encode("nope"), deps())).toBeNull();
  });
});
