/// <reference types="node" />

/**
 * Every symbology scans: each is rendered through the real rasterizer at
 * 203 DPI -- the 1-bit output a printer burns -- and read back with ZXing, a
 * decoder that shares no code with these encoders. A symbol that merely looks
 * right is not enough; this is the check that it says what was asked.
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { createCanvas, loadImage } from "@napi-rs/canvas";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import {
  prepareZXingModule,
  readBarcodesFromImageData,
  type ReadInputBarcodeFormat,
} from "zxing-wasm/reader";

import type { CanvasFactory, CanvasLike, ImageDecoder } from "./core/canvas.ts";
import { SCHEMA_VERSION, type BarcodeElement, type LabelDocument } from "./core/document.ts";
import { getPixel, type MonoRaster } from "./core/raster.ts";
import { rasterizeDocument } from "./raster/index.ts";
import { fitBarcodeBox } from "./editor/barcodeFit.ts";
import type { QrEcc, Symbology } from "./core/barcode/index.ts";

const nodeCanvas: CanvasFactory = (width, height) =>
  createCanvas(width, height) as unknown as CanvasLike;
const nodeDecoder: ImageDecoder = (src) => loadImage(src);

beforeAll(() => {
  // Offline: the wasm from node_modules, never the CDN the library defaults to.
  const require = createRequire(import.meta.url);
  const wasm = require.resolve("zxing-wasm/reader/zxing_reader.wasm");
  prepareZXingModule({ overrides: { wasmBinary: readFileSync(wasm).buffer as ArrayBuffer } });
});

async function render(el: BarcodeElement, dpi = 203): Promise<MonoRaster> {
  const doc: LabelDocument = {
    schemaVersion: SCHEMA_VERSION,
    id: "scan",
    name: "scan",
    sizeId: "4x6",
    orientation: "landscape",
    dpi,
    elements: [el],
  };
  return rasterizeDocument(doc, { createCanvas: nodeCanvas, decodeImage: nodeDecoder });
}

function imageData(raster: MonoRaster) {
  const data = new Uint8ClampedArray(raster.widthPx * raster.heightPx * 4);
  for (let y = 0; y < raster.heightPx; y++) {
    for (let x = 0; x < raster.widthPx; x++) {
      const v = getPixel(raster, x, y) ? 0 : 255;
      const i = (y * raster.widthPx + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  return { data, width: raster.widthPx, height: raster.heightPx, colorSpace: "srgb" as const };
}

async function scan(raster: MonoRaster, format: ReadInputBarcodeFormat) {
  const results = await readBarcodesFromImageData(imageData(raster) as unknown as ImageData, {
    formats: [format],
    tryHarder: true,
    maxNumberOfSymbols: 1,
  });
  return results.filter((r) => r.isValid);
}

function barcode(symbology: Symbology, value: string, box: Partial<BarcodeElement> = {}) {
  const el: BarcodeElement = {
    id: "b",
    kind: "barcode",
    x: 40,
    y: 40,
    widthPx: 1000,
    heightPx: symbology === "qr" || symbology === "datamatrix" ? 600 : 300,
    rotation: 0,
    symbology,
    value,
    ecc: "M" as QrEcc,
    showText: false,
    ...box,
  };
  return el;
}

const CASES: {
  symbology: Symbology;
  format: ReadInputBarcodeFormat;
  value: string;
  text?: string;
}[] = [
  { symbology: "code128", format: "Code128", value: "BIN-001 / shelf 4" },
  { symbology: "ean13", format: "EAN-13", value: "4006381333931" },
  { symbology: "qr", format: "QRCode", value: "https://example.com/item/42" },
  { symbology: "code39", format: "Code39", value: "PART-0042 A$" },
  { symbology: "code39", format: "Code39", value: "1" },
  { symbology: "itf14", format: "ITF", value: "15400141288763" },
  { symbology: "itf14", format: "ITF", value: "00012345600012" },
  {
    symbology: "gs1_128",
    format: "Code128",
    value: "(01)09506000134352(17)251231(10)ABC123",
    // ZXing reports GS1 data with the AIs bracketed, as people write them.
    text: "(01)09506000134352(17)251231(10)ABC123",
  },
  {
    symbology: "gs1_128",
    format: "Code128",
    value: "(00)106141411234567897(21)SER1(400)PO-77",
    text: "(00)106141411234567897(21)SER1(400)PO-77",
  },
  { symbology: "datamatrix", format: "DataMatrix", value: "A" },
  { symbology: "datamatrix", format: "DataMatrix", value: "SKU 12345678 lot 7 - café" },
  { symbology: "datamatrix", format: "DataMatrix", value: "X".repeat(150) },
  { symbology: "datamatrix", format: "DataMatrix", value: "0123456789".repeat(40) },
  { symbology: "pdf417", format: "PDF417", value: "BIN-001" },
  {
    symbology: "pdf417",
    format: "PDF417",
    value: "Ship to: Ada Lovelace, 12 St James's Sq, London; ref #A-77",
  },
  { symbology: "pdf417", format: "PDF417", value: "ORDER 4006381333931000123456789 qty=3 café" },
  { symbology: "pdf417", format: "PDF417", value: "Lorem ipsum dolor sit amet, 0123. ".repeat(12) },
];

describe("every symbology scans at 203 DPI", () => {
  for (const { symbology, format, value, text } of CASES) {
    const name = value.length > 40 ? `${value.slice(0, 40)}…` : value;
    it(`${symbology}: ${name}`, async () => {
      // Sized as the editor sizes it: the box fitted to whole-dot modules.
      const el = fitBarcodeBox(barcode(symbology, value));
      const results = await scan(await render(el), format);
      expect(results.map((r) => r.text)).toEqual([text ?? value]);
    });
  }
});

describe("at two dots a module, and turned", () => {
  for (const { symbology, format, value, text } of CASES.filter((c) => c.value.length < 60)) {
    it(`${symbology}: ${value}, 2-dot modules, rotated 90°`, async () => {
      const fitted = fitBarcodeBox(barcode(symbology, value, { rotation: 90 }), 2);
      // Centred on the 1218x812 label, so the turned symbol stays on it.
      const el = {
        ...fitted,
        x: Math.round(609 - fitted.widthPx / 2),
        y: Math.round(406 - fitted.heightPx / 2),
      };
      expect(el.widthPx).toBeLessThanOrEqual(812);
      const results = await scan(await render(el), format);
      expect(results.map((r) => r.text)).toEqual([text ?? value]);
    });
  }
});
