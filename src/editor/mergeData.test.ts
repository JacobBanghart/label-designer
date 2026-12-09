import { describe, expect, it } from "vite-plus/test";

import type { Dataset } from "../core/merge.ts";
import { resolveDocument } from "../core/merge.ts";
import {
  addVariables,
  createBoundText,
  describeImport,
  insertRecord,
  isCsvFile,
  isDataFile,
  readCsvFile,
  readDataFile,
  removeRecord,
  replacedMessage,
  sampleRecord,
} from "./mergeData.ts";
import { createDocument } from "./operations.ts";
import { applyTemplate, TEMPLATES } from "./templates.ts";
import { deflatedZip } from "./spreadsheet/testZip.ts";

/** A two-sheet .ods: a cover sheet, then the data. */
async function twoSheetOds(): Promise<File> {
  const cell = (text: string) => `<table:table-cell><text:p>${text}</text:p></table:table-cell>`;
  const row = (...cells: string[]) =>
    `<table:table-row>${cells.map(cell).join("")}</table:table-row>`;
  const bytes = await deflatedZip({
    mimetype: "application/vnd.oasis.opendocument.spreadsheet",
    "content.xml":
      `<office:document-content><office:body><office:spreadsheet>` +
      `<table:table table:name="Cover">${row("Read me")}</table:table>` +
      `<table:table table:name="Bins">${row("bin", "zip")}${row("A1", "02134")}${row("A2", "90210")}</table:table>` +
      `<table:table table:name="Blank"></table:table>` +
      `</office:spreadsheet></office:body></office:document-content>`,
  });
  return new File([bytes as BlobPart], "bins.ods");
}

describe("readDataFile", () => {
  it("reads a spreadsheet's first sheet with data when there is no one to ask", async () => {
    const result = await readDataFile(await twoSheetOds());
    // The cover sheet is a heading with no rows: said, naming the sheet.
    expect(result).toEqual({ ok: false, error: "Cover: The file has headers but no rows" });
  });

  it("asks which sheet when several have data, offering only those", async () => {
    let offered: string[] = [];
    const result = await readDataFile(await twoSheetOds(), {
      pickSheet: async (sheets) => {
        offered = sheets.map((s) => s.name);
        return 1;
      },
    });
    expect(offered).toEqual(["Cover", "Bins"]);
    expect(result).toEqual({
      ok: true,
      dataset: {
        names: ["bin", "zip"],
        records: [
          { bin: "A1", zip: "02134" },
          { bin: "A2", zip: "90210" },
        ],
      },
    });
  });

  it("reports a cancelled pick as cancelled, not as an error", async () => {
    const result = await readDataFile(await twoSheetOds(), { pickSheet: async () => null });
    expect(result).toEqual({ ok: false, cancelled: true });
  });

  it("still reads CSVs, whatever the browser calls them", async () => {
    const file = new File(["a,b\n1,2\n"], "x.csv", { type: "application/vnd.ms-excel" });
    expect(await readDataFile(file)).toEqual({
      ok: true,
      dataset: { names: ["a", "b"], records: [{ a: "1", b: "2" }] },
    });
    expect(isDataFile({ name: "x.xlsx", type: "" })).toBe(true);
    expect(isDataFile({ name: "x.docx", type: "" })).toBe(false);
  });
});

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
