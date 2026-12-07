import { describe, expect, it } from "vite-plus/test";

import type { Dataset } from "../core/merge.ts";
import { describeImport, insertRecord, isCsvFile, readCsvFile, removeRecord } from "./mergeData.ts";

const data: Dataset = {
  names: ["name"],
  records: [{ name: "a" }, { name: "b" }, { name: "c" }],
};

describe("isCsvFile", () => {
  it("recognises CSVs by type or extension, and nothing else", () => {
    expect(isCsvFile({ name: "people.csv", type: "" })).toBe(true);
    expect(isCsvFile({ name: "PEOPLE.CSV", type: "application/vnd.ms-excel" })).toBe(true);
    expect(isCsvFile({ name: "export", type: "text/csv" })).toBe(true);
    expect(isCsvFile({ name: "logo.png", type: "image/png" })).toBe(false);
    expect(isCsvFile({ name: "label.pdf", type: "application/pdf" })).toBe(false);
  });
});

describe("readCsvFile", () => {
  it("turns headings into variables and rows into records", async () => {
    const result = await readCsvFile(new Blob(["name,company\nAda,Analytical\nGrace,Navy\n"]));
    expect(result).toEqual({
      ok: true,
      dataset: {
        names: ["name", "company"],
        records: [
          { name: "Ada", company: "Analytical" },
          { name: "Grace", company: "Navy" },
        ],
      },
    });
    if (result.ok) {
      expect(describeImport("people.csv", result.dataset)).toBe(
        "Imported people.csv: 2 records, 2 columns (name, company).",
      );
    }
  });

  it("reports a file that is not usable CSV", async () => {
    const result = await readCsvFile(new Blob([""]));
    expect(result.ok).toBe(false);
  });
});

describe("removeRecord / insertRecord", () => {
  it("removes one record without touching the others", () => {
    expect(removeRecord(data, 1).records).toEqual([{ name: "a" }, { name: "c" }]);
    expect(data.records).toHaveLength(3);
    expect(removeRecord(data, 9)).toBe(data);
  });

  it("puts a removed record back where it was", () => {
    const removed = data.records[1]!;
    expect(insertRecord(removeRecord(data, 1), 1, removed)).toEqual(data);
    expect(insertRecord(removeRecord(data, 2), 2, data.records[2]!)).toEqual(data);
    expect(insertRecord({ names: ["name"], records: [] }, 5, removed).records).toEqual([removed]);
  });
});
