import { describe, expect, it } from "vite-plus/test";

import type { LabelSizeId, Orientation } from "../core/label.ts";
import { createDocument, setCustomLabelSize } from "./operations.ts";
import { labelSizeForPdfPage } from "./pdfLabelSize.ts";

const open = (size: LabelSizeId = "4x6", orientation: Orientation = "portrait") =>
  createDocument(size, orientation);
const inches = (widthIn: number, heightIn: number) => ({ widthIn, heightIn });
/** A page the size of a label; what is printed on it doesn't matter. */
const page = (w: number, h: number) => ({ page: inches(w, h), print: inches(0.4, 0.4) });
const letter = (w: number, h: number) => ({ page: inches(8.5, 11), print: inches(w, h) });

describe("labelSizeForPdfPage on a page the size of a label", () => {
  it.each([
    [4, 6, "4x6", "portrait"],
    [6, 4, "4x6", "landscape"],
    [2.25, 1.25, "2.25x1.25", "portrait"],
    [1.25, 2.25, "2.25x1.25", "landscape"],
    [2, 1, "2x1", "portrait"],
    [3, 2, "3x2", "portrait"],
    // A6, 100 x 150 mm, and 4x6 in whole points go on 4x6 labels.
    [4.13, 5.83, "4x6", "portrait"],
    [3.94, 5.91, "4x6", "portrait"],
  ] as const)("%f x %f in is %s %s", (w, h, sizeId, orientation) => {
    expect(labelSizeForPdfPage(page(w, h), open("1x1"))).toEqual({
      size: { sizeId, orientation },
      wholePage: true,
    });
  });

  it("makes a custom size when no named one is near", () => {
    expect(labelSizeForPdfPage(page(3.004, 1.5), open()).size).toEqual({
      sizeId: "custom",
      customSize: { shape: "rect", widthIn: 3, heightIn: 1.5 },
      orientation: "portrait",
    });
    expect(labelSizeForPdfPage(page(4, 8), open()).size.customSize).toMatchObject({ heightIn: 8 });
  });

  it("recognises a receipt, but not a label that is nearly one", () => {
    expect(labelSizeForPdfPage(page(80 / 25.4, 150 / 25.4), open()).size.sizeId).toBe("receipt80");
    expect(labelSizeForPdfPage(page(2.25, 4), open()).size.sizeId).not.toBe("receipt58");
  });

  it("uses the open label's own stock when the page fits it", () => {
    const metric = setCustomLabelSize(open(), {
      shape: "rect",
      widthIn: 100 / 25.4,
      heightIn: 150 / 25.4,
    });
    const { size } = labelSizeForPdfPage(page(6, 4), metric);
    expect(size).toEqual({
      sizeId: "custom",
      customSize: metric.customSize,
      orientation: "landscape",
    });
  });
});

describe("labelSizeForPdfPage on ordinary paper", () => {
  it("makes a shipping label, on the open stock when it takes one", () => {
    const shipping = letter(5.8, 3.8);
    for (const size of ["2x1", "4x4", "round144", "avery-5163", "receipt80"] as const) {
      expect(labelSizeForPdfPage(shipping, open(size)), size).toEqual({
        size: { sizeId: "4x6", orientation: "portrait" },
        wholePage: false,
      });
    }
    expect(labelSizeForPdfPage(shipping, open("4x6", "landscape")).size.orientation).toBe(
      "landscape",
    );
  });

  it("makes a small label for small print", () => {
    expect(labelSizeForPdfPage(letter(1.8, 0.8), open())).toEqual({
      size: { sizeId: "2x1", orientation: "portrait" },
      wholePage: false,
    });
    expect(labelSizeForPdfPage(letter(0.8, 1.8), open()).size).toEqual({
      sizeId: "2x1",
      orientation: "landscape",
    });
    expect(labelSizeForPdfPage(letter(1.8, 0.8), open("2.25x1.25")).size.sizeId).toBe("2.25x1.25");
  });

  it("shrinks a full page onto a shipping label", () => {
    expect(labelSizeForPdfPage(letter(7.5, 10), open("2x1")).size.sizeId).toBe("4x6");
  });
});
