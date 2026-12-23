/**
 * End to end through real pdf.js: PDFs are built with pdf-lib, rendered in Node
 * against @napi-rs/canvas, and the resulting PNG is decoded and inspected.
 */

import { beforeAll, describe, expect, it } from "vite-plus/test";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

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

/** What a letter page holds, in inches from its top-left. */
interface Sheet {
  /** Outlined labels; the first gets a marker square in its top-left corner. */
  labels?: Array<{ x: number; y: number; w: number; h: number }>;
  /** Solid boxes: the pieces of a label with no outer frame. */
  boxes?: Array<{ x: number; y: number; w: number; h: number }>;
  /** Lines of 10pt text, each at its baseline. */
  text?: Array<{ x: number; y: number; s: string }>;
}

/** A letter page laid out like a carrier's or a shipping app's label PDF. */
async function letterPdf(sheet: Sheet): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const pageH = 11;
  const page = pdf.addPage([8.5 * PT, pageH * PT]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const box = (r: { x: number; y: number; w: number; h: number }, solid: boolean) =>
    page.drawRectangle({
      x: r.x * PT,
      y: (pageH - r.y - r.h) * PT,
      width: r.w * PT,
      height: r.h * PT,
      ...(solid ? { color: rgb(0, 0, 0) } : { borderColor: rgb(0, 0, 0), borderWidth: 4 }),
    });
  (sheet.labels ?? []).forEach((r, i) => {
    box(r, false);
    if (i === 0) box({ x: r.x, y: r.y, w: 0.5, h: 0.5 }, true);
  });
  for (const r of sheet.boxes ?? []) box(r, true);
  for (const t of sheet.text ?? []) {
    page.drawText(t.s, { x: t.x * PT, y: (pageH - t.y) * PT, size: 10, font });
  }
  return pdf.save();
}

const INSTRUCTIONS = [
  "1. Print this page.",
  "2. Cut along the dashed line.",
  "3. Tape the label to the package.",
  "Do not cover the barcode with tape.",
];

describe("renderPdfForLabel on a letter page with more than the label", () => {
  /** The label came in at full size and the right shape: 4x6, filling the label. */
  function expectFullLabel(result: Awaited<ReturnType<typeof renderPdfForLabel>>) {
    expect(result).not.toBeNull();
    expect(result!.rotated).toBe(false);
    // Fills the label on its limiting side, and nearly on the other.
    expect(result!.widthPx === LABEL_W || result!.heightPx === LABEL_H).toBe(true);
    expect(result!.widthPx).toBeGreaterThan(LABEL_W * 0.95);
    expect(result!.heightPx).toBeGreaterThan(LABEL_H * 0.95);
  }

  it("takes just the label when cutting instructions sit beside it", async () => {
    const pdf = await letterPdf({
      labels: [{ x: 0.25, y: 0.25, w: 4, h: 6 }],
      text: INSTRUCTIONS.map((s, i) => ({ x: 4.75, y: 1 + i * 0.3, s })),
    });

    expectFullLabel(await renderPdfForLabel(pdf, LABEL_W, LABEL_H, deps()));
  });

  it("takes just the label when a receipt is printed under it", async () => {
    const pdf = await letterPdf({
      labels: [{ x: 0.25, y: 0.25, w: 4, h: 6 }],
      text: ["Receipt", "Postage $5.25", "Weight 0 lb 10 oz"].map((s, i) => ({
        x: 0.5,
        y: 7 + i * 0.3,
        s,
      })),
    });

    expectFullLabel(await renderPdfForLabel(pdf, LABEL_W, LABEL_H, deps()));
  });

  it("takes the first of two labels on one page", async () => {
    const pdf = await letterPdf({
      labels: [
        { x: 0.1, y: 0.25, w: 4, h: 6 },
        { x: 4.4, y: 0.25, w: 4, h: 6 },
      ],
    });

    const result = await renderPdfForLabel(pdf, LABEL_W, LABEL_H, deps());

    expectFullLabel(result);
    // The marked label is the left one, and its marker is top-left.
    const { dark } = await pixels(result!.src, result!.widthPx, result!.heightPx);
    const inset = Math.round(result!.widthPx * 0.05);
    expect(dark(inset, inset)).toBe(true);
    expect(dark(result!.widthPx - inset, inset)).toBe(false);
  });

  it("cuts the first label from two printed edge to edge", async () => {
    // No white between them to split on: the 8x6 block is cut down its middle.
    const pdf = await letterPdf({
      labels: [
        { x: 0.25, y: 0.25, w: 4, h: 6 },
        { x: 4.25, y: 0.25, w: 4, h: 6 },
      ],
    });

    const result = await renderPdfForLabel(pdf, LABEL_W, LABEL_H, deps());

    expectFullLabel(result);
    const { dark } = await pixels(result!.src, result!.widthPx, result!.heightPx);
    const inset = Math.round(result!.widthPx * 0.05);
    expect(dark(inset, inset)).toBe(true);
    expect(dark(result!.widthPx - inset, inset)).toBe(false);
  });

  it("cuts the top label from two landscape labels stacked edge to edge", async () => {
    const pdf = await letterPdf({
      labels: [
        { x: 1.25, y: 0.5, w: 6, h: 4 },
        { x: 1.25, y: 4.5, w: 6, h: 4 },
      ],
    });

    const result = await renderPdfForLabel(pdf, LABEL_W, LABEL_H, deps());

    expect(result).not.toBeNull();
    expect(result!.rotated).toBe(true);
    expect(result!.heightPx / result!.widthPx).toBeCloseTo(6 / 4, 1);
    // Turned clockwise: the top label's top-left marker is now top-right.
    const { dark } = await pixels(result!.src, result!.widthPx, result!.heightPx);
    const inset = Math.round(result!.widthPx * 0.05);
    expect(dark(result!.widthPx - inset, inset)).toBe(true);
    expect(dark(inset, inset)).toBe(false);
  });

  it("keeps a label with no outer frame in one piece", async () => {
    // Address, barcode and footer blocks with wide white gaps between them,
    // and instructions to the right: the blocks regroup into one 4x6 label.
    const pdf = await letterPdf({
      boxes: [
        { x: 0.25, y: 0.25, w: 1.5, h: 1 },
        { x: 0.25, y: 2, w: 4, h: 0.5 },
        { x: 0.5, y: 3.5, w: 3, h: 1.2 },
        { x: 2.75, y: 5.5, w: 1.5, h: 0.75 },
      ],
      text: INSTRUCTIONS.map((s, i) => ({ x: 5, y: 1 + i * 0.3, s })),
    });

    expectFullLabel(await renderPdfForLabel(pdf, LABEL_W, LABEL_H, deps()));
  });

  it("still imports a whole page that holds no label", async () => {
    // A full-page frame: nothing label-sized to pick out, so all of it.
    const pdf = await letterPdf({ labels: [{ x: 0.5, y: 0.5, w: 7.5, h: 10 }] });

    const result = await renderPdfForLabel(pdf, LABEL_W, LABEL_H, deps());

    expect(result).not.toBeNull();
    expect(result!.widthPx / result!.heightPx).toBeCloseTo(7.5 / 10, 1);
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

  it("measures a page, and renders all of it with its margins", async () => {
    const pdf = await framePdf(2.25, 1.25, { x: 0.5, y: 0.25, w: 1, h: 0.75 });
    const session = await openPdf(pdf, deps());
    try {
      const size = await session!.measure(1);
      expect(size!.page).toEqual({ widthIn: 2.25, heightIn: 1.25 });
      // The frame's line is 4 points thick, half of it outside the frame.
      expect(Math.abs(size!.print.widthIn - 1)).toBeLessThan(0.1);
      expect(Math.abs(size!.print.heightIn - 0.75)).toBeLessThan(0.1);
      const [w, h] = [Math.round(2.25 * 203), Math.round(1.25 * 203)];
      const whole = await session!.renderForLabel(1, w, h, true);
      expect(whole).toMatchObject({ widthPx: w, rotated: false });
      const { data } = await pixels(whole!.src, whole!.widthPx, whole!.heightPx);
      const print = contentBounds(data as Uint8ClampedArray, whole!.widthPx, whole!.heightPx)!;
      // Half an inch in from the left, as on the page: cropping would have put it at the edge.
      expect(Math.abs(print.x0 - 0.5 * 203)).toBeLessThan(8);
    } finally {
      await session!.close();
    }
  });
});
