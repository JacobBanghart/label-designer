import { describe, expect, it } from "vite-plus/test";
import { createCanvas } from "@napi-rs/canvas";
import { PDFDocument } from "pdf-lib";

import type { CanvasFactory, CanvasLike } from "../core/canvas.ts";
import { resolveGeometry } from "../core/label.ts";
import { resolveDocument, type Dataset } from "../core/merge.ts";
import { DEFAULT_ZPL_SETTINGS, encodeZpl } from "../core/zpl.ts";
import { rasterizeDocument } from "../raster/index.ts";
import { inToPt } from "../core/units.ts";
import {
  addElement,
  createBarcodeElement,
  createDocument,
  createTextElement,
  setLabelSize,
} from "./operations.ts";
import {
  defaultNameColumn,
  recordCountLabel,
  recordFileNames,
  renderMergeRun,
  safeFileStem,
  type MergeExportProgress,
} from "./mergeExport.ts";

const nodeCanvas: CanvasFactory = (width, height) =>
  createCanvas(width, height) as unknown as CanvasLike;
const fast = { rasterize: { createCanvas: nodeCanvas }, yieldToBrowser: async () => {} };

function badgeDoc() {
  let doc = createDocument("2x1", "portrait");
  doc = { ...doc, name: "Visitor badge" };
  doc = addElement(doc, { ...createTextElement(doc, "Name"), binding: "name" });
  doc = addElement(doc, { ...createBarcodeElement(doc, "code128"), binding: "badge" });
  return doc;
}

const people: Dataset = {
  names: ["name", "company", "badge"],
  records: [
    { name: "Ada Lovelace", company: "Analytical", badge: "B-001" },
    { name: "Grace Hopper", company: "Navy", badge: "B-002" },
    { name: "Ada Lovelace", company: "Elsewhere", badge: "B-003" },
  ],
};

/** Entry names from a zip's central directory. */
function zipNames(zip: Uint8Array): { names: string[]; datas: Uint8Array[] } {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = zip.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  let at = view.getUint32(end + 16, true);
  const names: string[] = [];
  const datas: Uint8Array[] = [];
  for (let i = 0; i < view.getUint16(end + 10, true); i++) {
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    names.push(new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength)));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    datas.push(zip.subarray(start, start + size));
    at += 46 + nameLength;
  }
  return { names, datas };
}

describe("renderMergeRun", () => {
  it("exports ZPL: every record's label, end to end, in one file with the printer's settings", async () => {
    const settings = {
      ...DEFAULT_ZPL_SETTINGS,
      darkness: 22,
      speedIps: 3,
      offsetXDots: 8,
      copies: 5,
    };
    const doc = badgeDoc();
    const result = await renderMergeRun(doc, people, { format: "zpl", zpl: settings, ...fast });
    if (!result.ok) throw new Error("expected a file");
    expect(result.filename).toBe("visitor-badge-3-labels.zpl");
    expect(result.count).toBe(3);

    // Exactly the bytes USB printing would send for each record, the copies on each.
    const expected: number[] = [];
    for (const record of people.records) {
      const raster = await rasterizeDocument(resolveDocument(doc, record), fast.rasterize);
      expected.push(...encodeZpl(raster, settings));
    }
    expect([...result.bytes]).toEqual(expected);

    const text = new TextDecoder().decode(result.bytes);
    expect(text.match(/\^XA/g)).toHaveLength(3);
    expect(text.match(/\^GFA,/g)).toHaveLength(3);
    expect(text).toContain("~SD22");
    expect(text).toContain("^PR3");
    // The offset is moved into each bitmap; the encodeZpl comparison above covers it.
    expect(text.match(/\^LS0\n/g)).toHaveLength(3);
    // Each record is its own format, so each carries the copies count.
    expect(text.match(/\^PQ\d+/g)).toEqual(["^PQ5", "^PQ5", "^PQ5"]);
  });

  it("exports a PDF with one page per record, each at the exact label size", async () => {
    const result = await renderMergeRun(badgeDoc(), people, { format: "pdf", ...fast });
    if (!result.ok) throw new Error("expected success");
    expect(result.filename).toBe("visitor-badge-3-labels.pdf");
    expect(result.count).toBe(3);

    const pdf = await PDFDocument.load(result.bytes);
    expect(pdf.getPageCount()).toBe(3);
    for (const page of pdf.getPages()) {
      expect(page.getWidth()).toBeCloseTo(inToPt(2), 1);
      expect(page.getHeight()).toBeCloseTo(inToPt(1), 1);
    }
  });

  it("lays a run on sheet stock out across sheets, not one label per page", async () => {
    const doc = setLabelSize(badgeDoc(), "avery-5167");
    const many: Dataset = {
      ...people,
      records: Array.from({ length: 85 }, (_, i) => ({
        name: `Guest ${i + 1}`,
        company: "",
        badge: `B-${i + 1}`,
      })),
    };
    const result = await renderMergeRun(doc, many, { format: "pdf", ...fast });
    if (!result.ok) throw new Error("expected success");
    const pdf = await PDFDocument.load(result.bytes);
    // 80 per sheet: two Letter pages.
    expect(pdf.getPageCount()).toBe(2);
    expect(pdf.getPage(0).getWidth()).toBeCloseTo(inToPt(8.5), 2);
    expect(pdf.getPage(0).getHeight()).toBeCloseTo(inToPt(11), 2);
  });

  it("exports a zip of 1-bit PNGs at native resolution, named from a column", async () => {
    const result = await renderMergeRun(badgeDoc(), people, {
      format: "png-zip",
      nameColumn: "name",
      ...fast,
    });
    if (!result.ok) throw new Error("expected success");
    expect(result.filename).toBe("visitor-badge-3-labels.zip");

    const { names, datas } = zipNames(result.bytes);
    expect(names).toEqual(["Ada-Lovelace.png", "Grace-Hopper.png", "Ada-Lovelace-2.png"]);

    const geometry = resolveGeometry("2x1", "portrait");
    for (const png of datas) {
      const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
      expect([...png.subarray(1, 4)]).toEqual([0x50, 0x4e, 0x47]); // "PNG"
      expect(view.getUint32(16)).toBe(geometry.widthPx);
      expect(view.getUint32(20)).toBe(geometry.heightPx);
      expect(png[24]).toBe(1); // bit depth
    }
    // Each record rendered its own label, not one label three times.
    expect(new Set(datas.map((d) => d.join(","))).size).toBe(3);
  });

  it("reports progress per record, then saving", async () => {
    const seen: MergeExportProgress[] = [];
    await renderMergeRun(badgeDoc(), people, {
      format: "png-zip",
      onProgress: (p) => seen.push(p),
      ...fast,
    });
    expect(seen).toEqual([
      { phase: "rendering", done: 0, total: 3 },
      { phase: "rendering", done: 1, total: 3 },
      { phase: "rendering", done: 2, total: 3 },
      { phase: "saving", total: 3 },
    ]);
  });

  it("stops between records when cancelled", async () => {
    const controller = new AbortController();
    let rendered = 0;
    const run = renderMergeRun(badgeDoc(), people, {
      format: "pdf",
      signal: controller.signal,
      onProgress: (p) => {
        if (p.phase === "rendering") rendered = p.done;
        if (p.phase === "rendering" && p.done === 1) controller.abort();
      },
      ...fast,
    });
    await expect(run).rejects.toMatchObject({ name: "AbortError" });
    expect(rendered).toBe(1);
  });

  it("refuses the whole run, rendering nothing, when any barcode will not encode", async () => {
    let doc = createDocument("2x1", "portrait");
    doc = addElement(doc, { ...createBarcodeElement(doc, "ean13"), binding: "upc" });
    const dataset: Dataset = {
      names: ["upc"],
      records: [{ upc: "012345678905" }, { upc: "not a number" }, { upc: "123" }],
    };
    let progressed = false;

    const result = await renderMergeRun(doc, dataset, {
      format: "pdf",
      onProgress: () => (progressed = true),
      ...fast,
    });

    if (result.ok) throw new Error("expected the run to be refused");
    expect(result.problems.map((p) => p.row)).toEqual([1, 2]);
    expect(progressed).toBe(false);
  });

  it("exports only the given rows, keeping each file's full-run name", async () => {
    let doc = createDocument("2x1", "portrait");
    doc = addElement(doc, { ...createBarcodeElement(doc, "ean13"), binding: "upc" });
    const dataset: Dataset = {
      names: ["upc"],
      records: [{ upc: "not a number" }, { upc: "012345678905" }, { upc: "036000291452" }],
    };
    const result = await renderMergeRun(doc, dataset, {
      format: "png-zip",
      rows: [1, 2],
      ...fast,
    });
    if (!result.ok) throw new Error("expected the valid rows to export");
    expect(result.count).toBe(2);
    expect(zipNames(result.bytes).names).toEqual([
      "untitled-label-002.png",
      "untitled-label-003.png",
    ]);

    // A bad row named in `rows` is still refused, reported by its dataset row.
    const refused = await renderMergeRun(doc, dataset, { format: "pdf", rows: [0, 2], ...fast });
    if (refused.ok) throw new Error("expected a refusal");
    expect(refused.problems.map((p) => p.row)).toEqual([0]);
  });
});

describe("file names", () => {
  it("numbers records when no column is chosen", () => {
    expect(recordFileNames(people.records, null, "badge")).toEqual([
      "badge-001.png",
      "badge-002.png",
      "badge-003.png",
    ]);
  });

  it("falls back to the record number for blank or unusable values", () => {
    const records = [{ id: "" }, { id: "///" }, { id: "ok" }];
    expect(recordFileNames(records, "id", "label")).toEqual([
      "label-001.png",
      "label-002.png",
      "ok.png",
    ]);
  });

  it("keeps names unique ignoring case", () => {
    const records = [{ id: "Bin" }, { id: "bin" }, { id: "BIN" }];
    expect(recordFileNames(records, "id", "x")).toEqual(["Bin.png", "bin-2.png", "BIN-3.png"]);
  });

  it("makes values safe for any filesystem", () => {
    expect(safeFileStem("Café / Ünïcode: 1*2?")).toBe("Cafe-Unicode-1-2");
    expect(safeFileStem("../../etc/passwd")).toBe("etc-passwd");
    expect(safeFileStem("...hidden")).toBe("hidden");
    expect(safeFileStem("con")).toBe("_con");
    expect(safeFileStem("LPT1.txt")).toBe("_LPT1.txt");
    expect(safeFileStem("a".repeat(200))).toHaveLength(80);
  });

  it("defaults to the first bound column", () => {
    expect(defaultNameColumn(badgeDoc(), people)).toBe("name");
    expect(defaultNameColumn(createDocument("2x1", "portrait"), people)).toBeNull();
  });

  it("labels counts naturally", () => {
    expect(recordCountLabel(1)).toBe("1 record");
    expect(recordCountLabel(20)).toBe("all 20 records");
  });
});
