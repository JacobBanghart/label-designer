import { describe, expect, it } from "vite-plus/test";

import { LABEL_SIZES } from "../core/label.ts";
import { searchStock, stockSizeText } from "./stockSearch.ts";

const ids = (query: string, family?: Parameters<typeof searchStock>[1]) =>
  searchStock(query, family).map((size) => size.id);

describe("searchStock", () => {
  it("lists everything for an empty search", () => {
    expect(searchStock("")).toHaveLength(LABEL_SIZES.length);
  });

  it("finds stock by part number, however it is typed", () => {
    expect(ids("5160")).toEqual(["avery-5160"]);
    expect(ids("8163")).toEqual(["avery-5163"]);
    expect(ids("dk1201")).toEqual(["brother-dk1201"]);
    expect(ids("DK-1201")).toEqual(["brother-dk1201"]);
    expect(ids("dk 1201")).toEqual(["brother-dk1201"]);
    expect(ids("l7160")).toEqual(["avery-l7160"]);
    expect(ids("30252")).toEqual(["dymo-30252"]);
    expect(ids("10010034")).toEqual(["4x6"]);
  });

  it("finds stock by size, either way round, in inches or mm", () => {
    expect(ids("4x6")).toEqual(expect.arrayContaining(["4x6", "dymo-1744907"]));
    expect(ids('6" x 4"')).toContain("4x6");
    expect(ids("62mm")).toEqual(expect.arrayContaining(["brother-dk2205", "brother-dk1202"]));
    expect(ids("63.5 x 38")).toContain("avery-l7160");
  });

  it("narrows by every word and by shelf", () => {
    expect(ids("dymo shipping")).toEqual(["dymo-30256", "dymo-30323", "dymo-1744907"]);
    expect(ids("address", "a4")).toEqual(["avery-l7160", "avery-l7161", "avery-l7163"]);
    expect(ids("", "letter")).toHaveLength(8);
    expect(ids("zzz")).toEqual([]);
  });
});

describe("stockSizeText", () => {
  const size = (id: string) => LABEL_SIZES.find((s) => s.id === id)!;
  it("says a size the way its maker sells it", () => {
    expect(stockSizeText(size("avery-5160"))).toBe('2.625" x 1"');
    expect(stockSizeText(size("dymo-30252"))).toBe('1.125" x 3.5"');
    expect(stockSizeText(size("brother-dk1209"))).toBe("62 x 29 mm");
    expect(stockSizeText(size("brother-dk2205"))).toBe("62 mm wide");
    expect(stockSizeText(size("avery-l7160"))).toBe("63.5 x 38.1 mm");
    expect(stockSizeText(size("round108"))).toBe('1.08" round');
  });
});
