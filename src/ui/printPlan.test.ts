import { describe, expect, it } from "vite-plus/test";

import type { LabelProblem } from "../editor/labelProblems.ts";
import type { RunProblems } from "../editor/runProblems.ts";
import { printPlan } from "./printPlan.ts";

function run(total: number, blockedRows: number[] = [], softRows: number[] = []): RunProblems {
  const rows = Array.from({ length: total }, (_, i) => i);
  return {
    total,
    blocking: blockedRows.map((row) => ({ row, elementId: "b", message: "bad" })),
    soft: softRows.map((row) => ({ row, elementId: "t", message: "empty" })),
    blockedRows,
    validRows: rows.filter((row) => !blockedRows.includes(row)),
  };
}

const clipped: LabelProblem = {
  kind: "off-label",
  ids: ["a"],
  message: "Text “Hi” extends past the label and will be cut off.",
  blocking: false,
  fix: { kind: "clamp", label: "Move onto label" },
};
const badBarcode: LabelProblem = {
  kind: "barcode",
  ids: ["b"],
  message: "Barcode “1” won’t print.",
  blocking: true,
  fix: null,
};

describe("printPlan", () => {
  it("prints a clean single label without asking", () => {
    expect(printPlan({ run: null, label: [], copies: 1 })).toMatchObject({
      ask: false,
      go: "Print",
      rows: null,
      run: { records: 1, copies: 1 },
    });
  });

  // It used to check merge runs only: a clipped single label printed unasked.
  it("always asks about a single label with problems", () => {
    expect(printPlan({ run: null, label: [clipped], copies: 1 })).toMatchObject({
      ask: true,
      title: "Print this label?",
      go: "Print anyway",
    });
    expect(printPlan({ run: null, label: [clipped], copies: 3 })).toMatchObject({
      title: "Print 3 labels?",
      go: "Print 3 anyway",
    });
  });

  it("refuses a single label whose barcode won't print", () => {
    expect(printPlan({ run: null, label: [badBarcode, clipped], copies: 1 })).toMatchObject({
      ask: true,
      title: "This label can’t print",
      go: null,
      rows: [],
    });
  });

  it("offers the valid labels of a run with blocked rows, saying which it skips", () => {
    const plan = printPlan({ run: run(10, [2, 6]), label: [], copies: 1 });
    expect(plan).toMatchObject({
      ask: true,
      title: "Print 8 labels?",
      detail: undefined,
      go: "Print the 8 valid labels",
      rows: [0, 1, 3, 4, 5, 7, 8, 9],
      note: "Skips rows 3 and 7, so 8 labels instead of 10.",
      run: { records: 8, copies: 1 },
    });
  });

  it("refuses a run in which no row can print", () => {
    expect(printPlan({ run: run(2, [0, 1]), label: [], copies: 1 })).toMatchObject({
      title: "Nothing to print",
      go: null,
    });
    expect(printPlan({ run: run(1, [0]), label: [], copies: 1 }).title).toBe(
      "This record can’t print",
    );
  });

  it("asks 'anyway' about soft problems in a run, and about a big clean run", () => {
    expect(printPlan({ run: run(3, [], [1]), label: [], copies: 1 })).toMatchObject({
      ask: true,
      go: "Print 3 anyway",
    });
    expect(printPlan({ run: run(3), label: [clipped], copies: 1 })).toMatchObject({
      ask: true,
      go: "Print 3 anyway",
    });
    expect(printPlan({ run: run(3), label: [], copies: 1 }).ask).toBe(false);
    expect(printPlan({ run: run(20), label: [], copies: 1 })).toMatchObject({
      ask: true,
      title: "Print 20 labels?",
      detail: "One for each of the 20 records in the Data tab.",
      go: "Print 20",
    });
  });

  it("calls a one-record run a record", () => {
    expect(printPlan({ run: run(1, [], [0]), label: [], copies: 1 }).title).toBe(
      "Print this record?",
    );
  });
});
