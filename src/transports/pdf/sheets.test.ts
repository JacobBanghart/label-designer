import { describe, expect, it } from "vite-plus/test";
import { PDFArray, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";

import { getLabelSize, resolveGeometry, stockSheet } from "../../core/label.ts";
import { createMonoRaster } from "../../core/raster.ts";
import { inToPt } from "../../core/units.ts";
import { layOutSheets } from "../../editor/sheetLayout.ts";

import { alignmentSheetHtml, buildSheetPdf, sheetHtml } from "./sheets.ts";

const stock = getLabelSize("avery-5163");
const layout = stockSheet(stock)!;
const geometry = resolveGeometry("avery-5163", "portrait", 300);

function job(count: number, start = 0) {
  const raster = createMonoRaster(geometry.widthPx, geometry.heightPx, 300);
  const labels = Array.from({ length: count }, () => raster);
  return {
    layout,
    sheets: layOutSheets(labels, layout, start).map((page) =>
      page.map(({ item, xIn, yIn }) => ({ raster: item, xIn, yIn })),
    ),
  };
}

describe("sheetHtml", () => {
  it("sets the page to the sheet's paper with no margin, labels at exact positions", async () => {
    const html = await sheetHtml(job(3, 8));
    expect(html).toContain("@page { size: 8.5in 11in; margin: 0; }");
    expect(html.match(/class="page"/g)).toHaveLength(2);
    // Position 9 (left column, bottom row), then 10, then 1 on sheet two.
    expect(html).toContain('style="left:0.1563in;top:8.5in;width:4in;height:2in"');
    expect(html).toContain('style="left:4.3438in;top:8.5in;width:4in;height:2in"');
    expect(html).toContain('style="left:0.1563in;top:0.5in;width:4in;height:2in"');
  });

  it("encodes a raster once however many copies it places", async () => {
    const html = await sheetHtml(job(10));
    expect(html.match(/data:image\/png/g)).toHaveLength(10);
    const urls = new Set(html.match(/data:image\/png;base64,[^"]+/g));
    expect(urls.size).toBe(1);
  });

  it("uses A4 paper for A4 sheets", async () => {
    const a4 = stockSheet(getLabelSize("avery-l7160"))!;
    expect(await sheetHtml({ layout: a4, sheets: [] })).toContain("size: 210mm 297mm");
  });
});

describe("buildSheetPdf", () => {
  it("makes sheet-sized pages with each label 1:1 at its slot", async () => {
    const pdf = await PDFDocument.load(await buildSheetPdf(job(12)));
    expect(pdf.getPageCount()).toBe(2);
    const page = pdf.getPage(0);
    expect(page.getWidth()).toBeCloseTo(inToPt(8.5), 3);
    expect(page.getHeight()).toBeCloseTo(inToPt(11), 3);

    // One embedded image for twelve placements, at native pixel size.
    const images = pdf.context
      .enumerateIndirectObjects()
      .map(([, object]) => object)
      .filter(
        (object): object is PDFRawStream =>
          object instanceof PDFRawStream &&
          object.dict.get(PDFName.of("Subtype")) === PDFName.of("Image"),
      );
    expect(images).toHaveLength(1);
    expect(images[0]!.dict.get(PDFName.of("Width"))?.toString()).toBe(String(geometry.widthPx));

    // The first label's placement: 4in x 2in at (0.15625in, 0.5in from the top).
    const contents = page.node.Contents();
    const streams = contents instanceof PDFArray ? contents.asArray() : [contents];
    const content = streams
      .map((ref) => pdf.context.lookup(ref))
      .filter((object): object is PDFRawStream => object instanceof PDFRawStream)
      .map((stream) => new TextDecoder().decode(decodePDFRawStream(stream).decode()))
      .join("\n");
    const x = inToPt(0.15625);
    const y = inToPt(11 - 0.5 - 2);
    expect(content).toContain(`1 0 0 1 ${x} ${y} cm`);
    expect(content).toContain(`${inToPt(4)} 0 0 ${inToPt(2)} 0 0 cm`);
  });
});

describe("alignmentSheetHtml", () => {
  it("draws every label outline at its template position, with a scale check", () => {
    const html = alignmentSheetHtml({
      layout,
      name: "Avery 5163",
      widthIn: stock.widthIn,
      heightIn: stock.heightIn,
      cornerRadiusIn: stock.cornerRadiusIn ?? 0,
    });
    expect(html.match(/<rect x=/g)).toHaveLength(10);
    expect(html).toContain('<rect x="0.1563" y="0.5" width="4" height="2" rx="0.2"/>');
    expect(html).toContain(">1 inch<");
    expect(html).toContain("Avery 5163 alignment test");
    expect(html).toContain('viewBox="0 0 8.5 11"');
    expect(html).toContain("Actual size");
  });
});
