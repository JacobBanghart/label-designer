import { describe, expect, it } from "vite-plus/test";
import { createCanvas } from "@napi-rs/canvas";

import type { CanvasFactory, CanvasLike } from "../core/canvas.ts";
import { DEFAULT_ZPL_SETTINGS, encodeZpl } from "../core/zpl.ts";
import { rasterizeDocument } from "../raster/index.ts";
import { zplFile } from "./exporters.ts";
import {
  addElement,
  createBarcodeElement,
  createDocument,
  createTextElement,
} from "./operations.ts";

const nodeCanvas: CanvasFactory = (width, height) =>
  createCanvas(width, height) as unknown as CanvasLike;
const rasterize = { createCanvas: nodeCanvas };

describe("ZPL export", () => {
  it("is the label as the USB path's ^GFA bitmap, with the printer's settings and one copy", async () => {
    let doc = createDocument("2x1", "landscape");
    doc = addElement(doc, createTextElement(doc, "Bin 4"));
    doc = addElement(doc, createBarcodeElement(doc, "datamatrix"));
    const settings = { ...DEFAULT_ZPL_SETTINGS, darkness: 9, inverted: true, copies: 3 };

    const bytes = await zplFile(doc, settings, rasterize);
    const raster = await rasterizeDocument(doc, rasterize);
    expect(bytes).toEqual(encodeZpl(raster, { ...settings, copies: 1 }));

    const text = new TextDecoder().decode(bytes);
    expect(text).toMatch(/^~SD09\n\^XA\n/);
    expect(text).toContain(`^PW${raster.widthPx}\n^LL${raster.heightPx}`);
    expect(text).toContain("^POI");
    expect(text).toContain("^PQ1\n^XZ");
  });
});
