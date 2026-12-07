import { describe, expect, it } from "vite-plus/test";

import type { Dataset } from "../core/merge.ts";
import { filterRecordRows, recordRows } from "./recordRows.ts";

const dataset: Dataset = {
  names: ["name", "company", "sku"],
  records: [
    { name: "Ada Lovelace", company: "Analytical Engines", sku: "A1" },
    { name: "Grace Hopper", company: "Navy", sku: "" },
    { name: "", company: "", sku: "" },
    { name: "Alan Turing", company: "Bletchley", sku: "T2" },
  ],
};
const problem = (row: number) => ({ row, elementId: "el", message: "bad" });

describe("recordRows", () => {
  it("summarises each record by its first values, and counts its problems", () => {
    const rows = recordRows(dataset, [problem(1)], [problem(1), problem(2)]);
    expect(rows[0]).toEqual({
      index: 0,
      summary: "Ada Lovelace · Analytical Engines · A1",
      errors: 0,
      warnings: 0,
    });
    expect(rows[1]).toMatchObject({ summary: "Grace Hopper · Navy", errors: 1, warnings: 1 });
    expect(rows[2]).toMatchObject({ summary: "(blank)", errors: 0, warnings: 1 });
  });
});

describe("filterRecordRows", () => {
  const rows = recordRows(dataset, [problem(1)], [problem(2)]);
  const indexes = (query: string, problemsOnly = false) =>
    filterRecordRows(rows, dataset, query, problemsOnly).map((r) => r.index);

  it("keeps every row for an empty filter", () => {
    expect(indexes("")).toEqual([0, 1, 2, 3]);
  });

  it("matches every word, in any value, ignoring case", () => {
    expect(indexes("grace navy")).toEqual([1]);
    expect(indexes("a")).toEqual([0, 1, 3]);
    expect(indexes("t2")).toEqual([3]);
  });

  it("finds a row by its number", () => {
    expect(indexes("4")).toEqual([3]);
  });

  it("can show only rows with a problem", () => {
    expect(indexes("", true)).toEqual([1, 2]);
    expect(indexes("grace", true)).toEqual([1]);
  });
});
