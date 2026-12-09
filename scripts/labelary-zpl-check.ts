/// <reference types="node" />

/**
 * Check the ZPL encoder against an independent ZPL renderer.
 *
 *   bun scripts/labelary-zpl-check.ts
 *
 * Encodes a few synthetic labels with encodeZpl, renders each through the
 * Labelary API (api.labelary.com), and compares the PNG it returns with the
 * MonoRaster pixel by pixel. Nobody here has a Zebra printer, so this is the
 * closest thing to one: Labelary is a widely used ZPL renderer that knows
 * nothing about this codebase.
 *
 * A dev script, not a test: the tests stay offline, and Labelary rate-limits
 * its free API, so this sends one request at a time with a pause between.
 * Only synthetic labels are sent -- never anyone's data.
 *
 * Run with bun, which loads the rasterizer's font imports as plain paths.
 */

import { inflateSync } from "node:zlib";

import { createCanvas } from "@napi-rs/canvas";

import type { CanvasFactory, CanvasLike } from "../src/core/canvas.ts";
import { SCHEMA_VERSION, type LabelDocument } from "../src/core/document.ts";
import { createMonoRaster, getPixel, setPixel, type MonoRaster } from "../src/core/raster.ts";
import {
  DEFAULT_ZPL_SETTINGS,
  encodeZpl,
  zplTextBlocks,
  type ZplSettings,
} from "../src/core/zpl.ts";
import { rasterizeDocument } from "../src/raster/index.ts";

const ENDPOINT = "https://api.labelary.com/v1/printers/8dpmm/labels";
const PAUSE_MS = 1500;

/* ---------------------------------------------------------------- PNG ---- */

/** Decode a grayscale or palette PNG (any bit depth Labelary uses) to "is black" per pixel. */
function decodePng(png: Uint8Array): { width: number; height: number; black: boolean[] } {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let colorType = 0;
  let palette: number[][] = [];
  const idat: Uint8Array[] = [];
  while (offset < png.length) {
    const length = view.getUint32(offset);
    const type = new TextDecoder().decode(png.subarray(offset + 4, offset + 8));
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      depth = data[8]!;
      colorType = data[9]!;
      if (data[12] !== 0) throw new Error("interlaced PNG not supported");
    } else if (type === "PLTE") {
      palette = [];
      for (let i = 0; i < data.length; i += 3) palette.push([data[i]!, data[i + 1]!, data[i + 2]!]);
    } else if (type === "IDAT") idat.push(data);
    offset += 12 + length;
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new Error(`PNG colour type ${colorType} not supported`);
  const bpp = Math.max(1, (channels * depth) / 8);
  const stride = Math.ceil((width * channels * depth) / 8);
  const raw = inflateSync(Buffer.concat(idat));
  const rows: Uint8Array[] = [];
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    const line = Uint8Array.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp]! : 0;
      const b = prev[i]!;
      const c = i >= bpp ? prev[i - bpp]! : 0;
      const p = a + b - c;
      const paeth =
        Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c)
          ? a
          : Math.abs(p - b) <= Math.abs(p - c)
            ? b
            : c;
      const add = [0, a, b, (a + b) >> 1, paeth][filter];
      if (add === undefined) throw new Error(`bad PNG filter ${filter}`);
      line[i] = (line[i]! + add) & 0xff;
    }
    rows.push(line);
    prev = line;
  }
  const sample = (line: Uint8Array, index: number): number => {
    if (depth === 8) return line[index]!;
    const perByte = 8 / depth;
    const byte = line[Math.floor(index / perByte)]!;
    const shift = 8 - depth * ((index % perByte) + 1);
    return (byte >> shift) & ((1 << depth) - 1);
  };
  const black: boolean[] = [];
  const maxValue = (1 << depth) - 1;
  for (const line of rows) {
    for (let x = 0; x < width; x++) {
      if (colorType === 3) {
        const [r, g, b] = palette[sample(line, x)]!;
        black.push(r! + g! + b! < 3 * 128);
      } else {
        black.push(sample(line, x * channels) < (maxValue + 1) / 2);
      }
    }
  }
  return { width, height, black };
}

/* ----------------------------------------------------------- fixtures ---- */

const nodeCanvas: CanvasFactory = (width, height) =>
  createCanvas(width, height) as unknown as CanvasLike;

/** Every compression case: margins, solid runs, repeats, noise, single dots. */
function patternRaster(widthPx: number, heightPx: number): MonoRaster {
  const raster = createMonoRaster(widthPx, heightPx, 203);
  let seed = 12345;
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let x = 0; x < widthPx; x++) {
    setPixel(raster, x, 0, true);
    setPixel(raster, x, heightPx - 1, true);
  }
  for (let y = 0; y < heightPx; y++) {
    setPixel(raster, 0, y, true);
    setPixel(raster, widthPx - 1, y, true);
  }
  for (let y = 10; y < 40; y++)
    for (let x = 10; x < widthPx - 10; x++) setPixel(raster, x, y, true);
  for (let y = 50; y < 90; y++)
    for (let x = 10; x < widthPx / 2; x++) setPixel(raster, x, y, (x + y) % 2 === 0);
  for (let y = 50; y < heightPx - 10; y++) {
    for (let x = Math.floor(widthPx / 2); x < widthPx - 10; x++)
      setPixel(raster, x, y, random() < 0.25);
  }
  for (let i = 0; i < Math.min(widthPx, heightPx) - 100; i++)
    setPixel(raster, 10 + i, 95 + i, true);
  return raster;
}

/** A synthetic shipping-style label through the real rasterizer. */
async function renderedLabel(): Promise<MonoRaster> {
  const base = { rotation: 0 };
  const text = {
    ...base,
    kind: "text" as const,
    fontFamily: "sans-serif",
    bold: false,
    italic: false,
    align: "left" as const,
    verticalAlign: "top" as const,
  };
  const doc: LabelDocument = {
    schemaVersion: SCHEMA_VERSION,
    id: "labelary-check",
    name: "Labelary check",
    sizeId: "4x6",
    orientation: "portrait",
    dpi: 203,
    elements: [
      {
        ...text,
        id: "t1",
        x: 40,
        y: 40,
        widthPx: 730,
        heightPx: 120,
        text: "SAMPLE LABEL",
        fontSizePx: 96,
        bold: true,
      },
      {
        ...text,
        id: "t2",
        x: 40,
        y: 170,
        widthPx: 730,
        heightPx: 200,
        text: "123 Example Street\nTestville 00000",
        fontSizePx: 48,
      },
      {
        ...base,
        id: "r1",
        kind: "rect",
        x: 30,
        y: 400,
        widthPx: 752,
        heightPx: 6,
        strokeWidthPx: 6,
        filled: true,
        cornerRadiusPx: 0,
      },
      {
        ...base,
        id: "b1",
        kind: "barcode",
        x: 60,
        y: 440,
        widthPx: 690,
        heightPx: 220,
        symbology: "code128",
        value: "TEST-0001-ABC",
        ecc: "M",
        showText: true,
      },
      {
        ...base,
        id: "q1",
        kind: "barcode",
        x: 60,
        y: 720,
        widthPx: 360,
        heightPx: 360,
        symbology: "qr",
        value: "https://example.com/sample/0001",
        ecc: "M",
        showText: false,
      },
      {
        ...base,
        id: "e1",
        kind: "ellipse",
        x: 480,
        y: 740,
        widthPx: 260,
        heightPx: 260,
        strokeWidthPx: 8,
        filled: false,
      },
      {
        ...base,
        id: "l1",
        kind: "line",
        x: 0,
        y: 0,
        widthPx: 0,
        heightPx: 0,
        strokeWidthPx: 3,
        points: [440, 1120, 780, 1180],
      },
    ],
  } as LabelDocument;
  return rasterizeDocument(doc, { createCanvas: nodeCanvas });
}

/**
 * What the printer should produce for a setting: the raster moved, then
 * turned. The offset is in the label's own frame, so it is applied before the
 * 180-degree turn: with Flipped, +X still moves the content towards the
 * label's right as it reads, which is the opposite way across the printhead.
 * That is how ^LS/^LT combine with ^POI (Zebra: "^POI inverts the x,y
 * coordinates. All image placement is relative to these inverted
 * coordinates"), and how TSPL's REFERENCE combines with DIRECTION 1. See
 * docs/direct-usb.md.
 */
function transformed(raster: MonoRaster, settings: ZplSettings): (x: number, y: number) => boolean {
  return (x, y) => {
    let sx = x;
    let sy = y;
    if (settings.inverted) {
      sx = raster.widthPx - 1 - sx;
      sy = raster.heightPx - 1 - sy;
    }
    return getPixel(raster, sx - settings.offsetXDots, sy - settings.offsetYDots);
  };
}

/* --------------------------------------------------------------- main ---- */

interface Case {
  name: string;
  raster: MonoRaster;
  settings: ZplSettings;
  /**
   * Extra dots of Labelary canvas around the label. Labelary sizes its image
   * from the inches in the URL, not from ^PW/^LL, and rounds some sizes down
   * a dot (457 dots asked as 2.251" renders 456 wide). Padding keeps the whole
   * label on the canvas; the padding itself must come back white. Labelary
   * centres a ^PW narrower than its canvas, as a centre-guided printer would,
   * so the comparison shifts by half the extra width.
   */
  padDots?: number;
  /**
   * Send the plain-text form (zplTextBlocks) as a Windows text-only queue
   * might deliver it: CR LF line ends, and a form feed between every two
   * blocks, as if each band had landed on a page of its own.
   */
  text?: boolean;
}

function zplFor({ raster, settings, text }: Case): string {
  if (!text) return new TextDecoder().decode(encodeZpl(raster, settings));
  return zplTextBlocks(raster, settings)
    .map((block) => block.replace(/\n/g, "\r\n"))
    .join("\f");
}

async function check(item: Case): Promise<boolean> {
  const { name, raster, settings, padDots = 0 } = item;
  const zpl = zplFor(item);
  const widthIn = ((raster.widthPx + padDots) / 203).toFixed(3);
  const heightIn = ((raster.heightPx + padDots) / 203).toFixed(3);
  const response = await fetch(`${ENDPOINT}/${widthIn}x${heightIn}/0/`, {
    method: "POST",
    headers: { Accept: "image/png", "Content-Type": "application/x-www-form-urlencoded" },
    // ZPL here is plain ASCII, so the text is the bytes.
    body: zpl,
  });
  if (!response.ok) {
    console.log(`${name}: Labelary answered ${response.status}: ${await response.text()}`);
    return false;
  }
  const png = decodePng(new Uint8Array(await response.arrayBuffer()));
  const shiftX = Math.floor((png.width - raster.widthPx) / 2);
  const moved = transformed(raster, settings);
  const expected = (x: number, y: number) => moved(x - shiftX, y);
  let mismatched = 0;
  let inked = 0;
  const width = Math.max(png.width, raster.widthPx);
  const height = Math.max(png.height, raster.heightPx);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const got = x < png.width && y < png.height ? png.black[y * png.width + x]! : false;
      const want = expected(x, y);
      if (want) inked++;
      if (got !== want) mismatched++;
    }
  }
  const verdict = mismatched === 0 ? "EXACT MATCH" : `${mismatched} pixels differ`;
  console.log(
    `${name}: raster ${raster.widthPx}x${raster.heightPx}, Labelary PNG ${png.width}x${png.height}, ` +
      `${inked} black dots, ZPL ${zpl.length} bytes -> ${verdict}`,
  );
  return mismatched === 0;
}

const pattern = patternRaster(406, 203);
const rendered = await renderedLabel();
const cases: Case[] = [
  { name: "2x1 pattern", raster: pattern, settings: DEFAULT_ZPL_SETTINGS },
  {
    name: "2.25x1.25 pattern, odd width",
    raster: patternRaster(457, 254),
    settings: DEFAULT_ZPL_SETTINGS,
    padDots: 8,
  },
  { name: "4x6 rendered label", raster: rendered, settings: DEFAULT_ZPL_SETTINGS },
  {
    name: "2x1 pattern, Flipped (^POI)",
    raster: pattern,
    settings: { ...DEFAULT_ZPL_SETTINGS, inverted: true },
  },
  {
    name: "2x1 pattern, offset +13,+8",
    raster: pattern,
    settings: { ...DEFAULT_ZPL_SETTINGS, offsetXDots: 13, offsetYDots: 8 },
  },
  {
    name: "2x1 pattern, offset -9,-5",
    raster: pattern,
    settings: { ...DEFAULT_ZPL_SETTINGS, offsetXDots: -9, offsetYDots: -5 },
  },
  {
    name: "2x1 pattern, Flipped and offset +13,+8",
    raster: pattern,
    settings: { ...DEFAULT_ZPL_SETTINGS, inverted: true, offsetXDots: 13, offsetYDots: 8 },
  },
  {
    name: "2x1 pattern, Flipped and offset -9,-5",
    raster: pattern,
    settings: { ...DEFAULT_ZPL_SETTINGS, inverted: true, offsetXDots: -9, offsetYDots: -5 },
  },
  { name: "2x1 pattern, text queue", raster: pattern, settings: DEFAULT_ZPL_SETTINGS, text: true },
  {
    name: "4x6 rendered label, text queue",
    raster: rendered,
    settings: DEFAULT_ZPL_SETTINGS,
    text: true,
  },
  {
    name: "2x1 pattern, text queue, Flipped",
    raster: pattern,
    settings: { ...DEFAULT_ZPL_SETTINGS, inverted: true },
    text: true,
  },
  {
    name: "2x1 pattern, text queue, offset +13,+8",
    raster: pattern,
    settings: { ...DEFAULT_ZPL_SETTINGS, offsetXDots: 13, offsetYDots: 8 },
    text: true,
  },
  {
    name: "2x1 pattern, text queue, Flipped and offset +13,+8",
    raster: pattern,
    settings: { ...DEFAULT_ZPL_SETTINGS, inverted: true, offsetXDots: 13, offsetYDots: 8 },
    text: true,
  },
];

let allExact = true;
for (const [index, item] of cases.entries()) {
  if (index > 0) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  allExact = (await check(item)) && allExact;
}
process.exit(allExact ? 0 : 1);
