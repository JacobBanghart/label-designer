import { describe, expect, it } from "vite-plus/test";

import type { Dataset } from "../core/merge.ts";
import {
  addElement,
  createBarcodeElement,
  createDocument,
  createTextElement,
} from "./operations.ts";
import {
  blockingSummary,
  hasProblems,
  onlyRows,
  rowList,
  runGoLabel,
  runProblems,
  skippedNote,
  skippedReport,
  softSummary,
  validRecords,
} from "./runProblems.ts";

function doc() {
  let d = createDocument("2x1", "portrait");
  d = addElement(d, { ...createTextElement(d, "Name"), binding: "name" });
  d = addElement(d, { ...createBarcodeElement(d, "ean13"), binding: "upc" });
  return d;
}

const GOOD = "012345678905";

const data: Dataset = {
  names: ["name", "upc"],
  records: [
    { name: "Ada", upc: GOOD },
    { name: "", upc: GOOD }, // soft: empty name
    { name: "Grace", upc: "nope" }, // blocking
    { name: "", upc: "123" }, // both
  ],
};

describe("runProblems", () => {
  it("lists blocking and soft problems together, with the rows that can still go", () => {
    const p = runProblems(doc(), data);
    expect(p.total).toBe(4);
    expect(p.blocking.map((x) => x.row)).toEqual([2, 3]);
    expect(p.soft.map((x) => x.row)).toEqual([1, 3]);
    expect(p.blockedRows).toEqual([2, 3]);
    expect(p.validRows).toEqual([0, 1]);
    expect(hasProblems(p)).toBe(true);
    expect(blockingSummary(p)).toBe("2 of 4 records won’t print: their barcode won’t encode.");
    expect(softSummary(p)).toBe("2 of 4 records may not print as intended.");
  });

  it("offers the valid labels when some rows block, and says which are skipped", () => {
    const p = runProblems(doc(), data);
    expect(runGoLabel(p, "Export")).toBe("Export the 2 valid labels");
    expect(runGoLabel(p, "Print")).toBe("Print the 2 valid labels");
    expect(skippedNote(p)).toBe("Skips rows 3 and 4, so 2 labels instead of 4.");
    expect(skippedReport(p)).toBe(" Skipped rows 3 and 4 (barcode won’t encode).");
    expect(validRecords(data, p).records).toEqual([data.records[0], data.records[1]]);
  });

  it("offers nothing to go ahead with when every row blocks", () => {
    const p = runProblems(doc(), { ...data, records: [data.records[2]!] });
    expect(runGoLabel(p, "Print")).toBeNull();
    expect(skippedNote(p)).toBeNull();
    expect(blockingSummary(p)).toBe("This record won’t print: its barcode won’t encode.");
  });

  it("asks 'anyway' for soft problems only, and plainly for none", () => {
    const soft = runProblems(doc(), { ...data, records: data.records.slice(0, 2) });
    expect(soft.blockedRows).toEqual([]);
    expect(runGoLabel(soft, "Export", "Export PDF")).toBe("Export PDF anyway");
    expect(validRecords(data, soft)).toBe(data);
    expect(skippedReport(soft)).toBe("");

    const clean = runProblems(doc(), { ...data, records: [data.records[0]!] });
    expect(hasProblems(clean)).toBe(false);
    expect(runGoLabel(clean, "Print")).toBe("Print");
    expect(blockingSummary(clean)).toBeNull();
    expect(softSummary(clean)).toBeNull();
  });
});

describe("rowList", () => {
  it("names rows 1-based, shortening long lists", () => {
    expect(rowList([2])).toBe("row 3");
    expect(rowList([2, 6])).toBe("rows 3 and 7");
    expect(rowList([0, 1, 2, 3, 4])).toBe("rows 1, 2, 3, 4 and 5");
    expect(rowList([0, 1, 2, 3, 4, 5, 6])).toBe("rows 1, 2, 3, 4 and 3 more");
  });
});

describe("onlyRows", () => {
  it("keeps the problems of the rows in the run, by their dataset rows", () => {
    const p = onlyRows(runProblems(doc(), data), [3]);
    expect(p.total).toBe(1);
    expect(p.blocking.map((x) => x.row)).toEqual([3]);
    expect(p.soft.map((x) => x.row)).toEqual([3]);
    expect(p.blockedRows).toEqual([3]);
    expect(p.validRows).toEqual([]);
    expect(blockingSummary(p)).toBe("This record won’t print: its barcode won’t encode.");

    const fine = onlyRows(runProblems(doc(), data), [0, 1]);
    expect(fine.validRows).toEqual([0, 1]);
    expect(fine.blocking).toEqual([]);
  });
});
