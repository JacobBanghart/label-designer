import { describe, expect, it } from "vite-plus/test";
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib";

import { goldenRaster } from "../../core/fixtures/index.ts";
import { resolveGeometry } from "../../core/label.ts";
import { createMonoRaster } from "../../core/raster.ts";
import { inToPt } from "../../core/units.ts";

import { createPdfPages, labelPageHtml } from "./index.ts";

describe("createPdfPages", () => {
  it("writes one page per raster, each at the exact label size", async () => {
    const geometry = resolveGeometry("2x1", "portrait");
    const pages = await createPdfPages();
    for (let i = 0; i < 5; i++) {
      await pages.addPage(createMonoRaster(geometry.widthPx, geometry.heightPx, geometry.dpi));
    }
    expect(pages.pageCount).toBe(5);

    const pdf = await PDFDocument.load(await pages.save());
    expect(pdf.getPageCount()).toBe(5);
    for (const page of pdf.getPages()) {
      expect(page.getWidth()).toBeCloseTo(inToPt(2), 1);
      expect(page.getHeight()).toBeCloseTo(inToPt(1), 1);
    }
  });

  it("embeds each page's image at its native pixel size, never resampled", async () => {
    const pages = await createPdfPages();
    await pages.addPage(goldenRaster());
    await pages.addPage(goldenRaster());
    const pdf = await PDFDocument.load(await pages.save());

    const images = pdf.context
      .enumerateIndirectObjects()
      .map(([, object]) => object)
      .filter(
        (object): object is PDFRawStream =>
          object instanceof PDFRawStream &&
          object.dict.get(PDFName.of("Subtype")) === PDFName.of("Image"),
      );
    expect(images).toHaveLength(2);
    for (const image of images) {
      expect(image.dict.get(PDFName.of("Width"))?.toString()).toBe("16");
      expect(image.dict.get(PDFName.of("Height"))?.toString()).toBe("8");
    }
  });

  it("is a valid empty PDF before any page is added", async () => {
    const pages = await createPdfPages();
    expect(pages.pageCount).toBe(0);
  });
});

describe("labelPageHtml", () => {
  it("makes each page exactly the label, with no margin, smoothing or colour adjustment", () => {
    const html = labelPageHtml({
      images: ["data:a", "data:b"],
      widthIn: 4,
      heightIn: 6,
      copies: 2,
      rotation: 0,
    });
    expect(html).toContain("@page { size: 4in 6in; margin: 0; }");
    expect(html).toMatch(/width: 4in;\s+height: 6in;/);
    expect(html).toContain("image-rendering: pixelated;");
    expect(html).toContain("print-color-adjust: exact;");
    // Copies consecutive per label.
    expect([...html.matchAll(/src="(data:\w)"/g)].map((m) => m[1])).toEqual([
      "data:a",
      "data:a",
      "data:b",
      "data:b",
    ]);
  });

  it("turns the page with the label on a quarter turn, so nothing is scaled to fit", () => {
    const html = labelPageHtml({
      images: ["data:a"],
      widthIn: 2,
      heightIn: 1,
      copies: 1,
      rotation: 90,
    });
    expect(html).toContain("@page { size: 1in 2in; margin: 0; }");
    expect(html).toContain("rotate(90deg)");
  });
});
