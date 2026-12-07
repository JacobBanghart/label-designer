import { describe, expect, it } from "vite-plus/test";

import type { Dataset } from "../core/merge.ts";
import { resolveDocument } from "../core/merge.ts";
import {
  addVariables,
  createBoundText,
  describeImport,
  insertRecord,
  isCsvFile,
  readCsvFile,
  removeRecord,
  replacedMessage,
  sampleRecord,
} from "./mergeData.ts";
import { createDocument } from "./operations.ts";
import { applyTemplate, TEMPLATES } from "./templates.ts";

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

describe("replacedMessage", () => {
  const twenty: Dataset = { names: ["name"], records: Array.from({ length: 20 }, () => ({})) };

  // The first import after the Name badge template said "Replaced 0 rows".
  it("says loaded when there were no rows before", () => {
    expect(replacedMessage({ names: ["name", "company"], records: [] }, twenty, "a.csv")).toBe(
      "Loaded 20 rows from a.csv.",
    );
  });

  it("says replaced, with both counts, when there were", () => {
    expect(replacedMessage(data, twenty, "a.csv")).toBe("Replaced 3 rows with 20 rows from a.csv.");
  });
});

describe("addVariables", () => {
  const badge = applyTemplate(createDocument(), TEMPLATES.find((t) => t.id === "badge")!);

  it("seeds one example row from what the template shows", () => {
    const sample = sampleRecord(badge, ["name", "company"]);
    expect(sample.name).toBeTruthy();
    expect(sample.company).toBeTruthy();
    const next = addVariables({ names: [], records: [] }, ["name", "company"], sample);
    expect(next).toEqual({ names: ["name", "company"], records: [sample] });
    // The label looks the same with the row as without it.
    expect(resolveDocument(badge, next.records[0]!)).toEqual(badge);
  });

  it("keeps existing rows, giving them the new variables", () => {
    const next = addVariables(data, ["name", "price"], { name: "x", price: "1" });
    expect(next.names).toEqual(["name", "price"]);
    expect(next.records).toEqual([
      { name: "a", price: "" },
      { name: "b", price: "" },
      { name: "c", price: "" },
    ]);
  });

  it("adds no row without a sample", () => {
    expect(addVariables({ names: [], records: [] }, ["a"])).toEqual({ names: ["a"], records: [] });
  });
});

describe("createBoundText", () => {
  it("is a one-line text box bound to the variable, shrinking to fit", () => {
    const doc = createDocument();
    const el = createBoundText(doc, "name", "Ada Lovelace");
    expect(el.binding).toBe("name");
    expect(el.text).toBe("Ada Lovelace");
    expect(el.shrinkToFit).toBe(true);
    expect(el.heightPx).toBeLessThan(el.fontSizePx * 2);
  });

  it("shows the variable's name when there is no value yet", () => {
    expect(createBoundText(createDocument(), "sku", "  ").text).toBe("sku");
  });

  it("lands in free space, not on top of what is there", () => {
    const doc = createDocument();
    const first = createBoundText(doc, "name");
    const withFirst = { ...doc, elements: [first] };
    const second = createBoundText(withFirst, "company");
    const overlaps =
      second.x < first.x + first.widthPx &&
      first.x < second.x + second.widthPx &&
      second.y < first.y + first.heightPx &&
      first.y < second.y + second.heightPx;
    expect(overlaps).toBe(false);
  });
});
