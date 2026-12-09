import { describe, expect, it } from "vite-plus/test";

import { getLabelSize, stockSheet } from "../core/label.ts";
import {
  imposeLabels,
  layOutSheets,
  nextStart,
  sheetCount,
  sheetSlots,
  slotsPerSheet,
} from "./sheetLayout.ts";

const avery5160 = stockSheet(getLabelSize("avery-5160"))!;
const avery5163 = stockSheet(getLabelSize("avery-5163"))!;

describe("sheetSlots", () => {
  it("numbers slots across then down, at the template's positions", () => {
    const slots = sheetSlots(avery5160);
    expect(slots).toHaveLength(30);
    expect(slots[0]).toEqual({ index: 0, row: 0, column: 0, xIn: 0.1875, yIn: 0.5 });
    expect(slots[1]).toMatchObject({ row: 0, column: 1, xIn: 2.9375, yIn: 0.5 });
    expect(slots[3]).toMatchObject({ row: 1, column: 0, xIn: 0.1875, yIn: 1.5 });
    expect(slots[29]).toMatchObject({ row: 9, column: 2, xIn: 5.6875, yIn: 9.5 });
  });
});

describe("imposeLabels", () => {
  it("fills sheets in order", () => {
    const sheets = imposeLabels(12, avery5163);
    expect(sheets.map((s) => s.length)).toEqual([10, 2]);
    expect(sheets[1]).toEqual([
      { label: 10, slot: 0 },
      { label: 11, slot: 1 },
    ]);
  });

  it("starts a partly used sheet at the chosen position", () => {
    const sheets = imposeLabels(5, avery5163, 7);
    expect(sheets).toEqual([
      [
        { label: 0, slot: 7 },
        { label: 1, slot: 8 },
        { label: 2, slot: 9 },
      ],
      [
        { label: 3, slot: 0 },
        { label: 4, slot: 1 },
      ],
    ]);
    expect(sheetCount(5, avery5163, 7)).toBe(2);
    expect(nextStart(5, avery5163, 7)).toBe(2);
  });

  it("clamps a start position off the sheet", () => {
    expect(imposeLabels(1, avery5163, 99)).toEqual([[{ label: 0, slot: 9 }]]);
    expect(imposeLabels(1, avery5163, -3)).toEqual([[{ label: 0, slot: 0 }]]);
    expect(slotsPerSheet(avery5160)).toBe(30);
    expect(sheetCount(0, avery5160)).toBe(0);
  });
});

describe("layOutSheets", () => {
  it("puts each item at its slot's position", () => {
    const sheets = layOutSheets(["a", "b", "c"], avery5160, 29);
    expect(sheets).toEqual([
      [{ item: "a", xIn: 5.6875, yIn: 9.5 }],
      [
        { item: "b", xIn: 0.1875, yIn: 0.5 },
        { item: "c", xIn: 2.9375, yIn: 0.5 },
      ],
    ]);
  });
});
