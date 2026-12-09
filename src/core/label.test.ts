import { describe, expect, it } from "vite-plus/test";

import {
  CUSTOM_SIZE_ID,
  LABEL_SIZES,
  LIBRARY_SIZES,
  PRESET_SIZES,
  chooseStock,
  documentSheet,
  stockSheet,
  documentGeometry,
  formatDimensions,
  hasUnprintableArea,
  resolveGeometry,
  sizeName,
  stockUse,
  supportsOrientation,
  validateCustomSize,
} from "./label.ts";

describe("presets", () => {
  it("keeps every id older documents were saved with", () => {
    const ids = LABEL_SIZES.map((size) => size.id);
    for (const id of ["4x6", "2x1", "round108", "round144"]) expect(ids).toContain(id);
  });

  it("names every preset by what it is for, once", () => {
    const uses = PRESET_SIZES.map((size) => size.use);
    expect(uses.every((use) => use.trim().length > 0)).toBe(true);
    expect(new Set(uses).size).toBe(uses.length);
    expect(stockUse({ sizeId: "4x6" })).toBe("Shipping label");
    expect(stockUse({ sizeId: CUSTOM_SIZE_ID })).toBeNull();
  });

  it("offers the common thermal stocks and receipt rolls", () => {
    const names = PRESET_SIZES.map((size) => sizeName(size, "portrait"));
    expect(names).toEqual([
      '4" x 6"',
      '4" x 4"',
      '4" x 3"',
      '3" x 2"',
      '2.25" x 1.25"',
      '2" x 1"',
      '1.5" x 1"',
      '1" x 1"',
      '1.08" round',
      '1.44" round',
      "80 x 150 mm",
      "58 x 100 mm",
    ]);
  });

  it("every preset is itself a valid custom size, so the limits admit real stock", () => {
    for (const size of LABEL_SIZES) {
      const { id: _id, label: _label, ...stock } = size;
      expect(validateCustomSize(stock).ok).toBe(true);
    }
  });
});

describe("stock library", () => {
  it("gives every stock its own id, after the presets", () => {
    const ids = LABEL_SIZES.map((size) => size.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(LABEL_SIZES.slice(PRESET_SIZES.length).map((s) => s.id)).toEqual(
      LIBRARY_SIZES.map((s) => s.id),
    );
  });

  it("names every library stock by brand and part number, findable by it", () => {
    for (const size of LIBRARY_SIZES) {
      expect(size.label.startsWith(size.brand) || size.brand === "Zebra").toBe(true);
      expect(size.codes.length).toBeGreaterThan(0);
    }
  });

  const sheets = LIBRARY_SIZES.filter((size) => "sheet" in size);

  it("has US Letter and A4 sheets", () => {
    expect(sheets.filter((s) => s.sheet.paper === "letter").length).toBeGreaterThanOrEqual(8);
    expect(sheets.filter((s) => s.sheet.paper === "a4").length).toBeGreaterThanOrEqual(5);
  });

  for (const size of sheets) {
    it(`${size.label}: every label fits on the page, without overlapping`, () => {
      const { sheet } = size;
      expect(sheet.pitchXIn).toBeGreaterThanOrEqual(size.widthIn - 1e-9);
      expect(sheet.pitchYIn).toBeGreaterThanOrEqual(size.heightIn - 1e-9);
      const right = sheet.leftIn + (sheet.columns - 1) * sheet.pitchXIn + size.widthIn;
      const bottom = sheet.topIn + (sheet.rows - 1) * sheet.pitchYIn + size.heightIn;
      expect(right).toBeLessThanOrEqual(sheet.pageWidthIn);
      expect(bottom).toBeLessThanOrEqual(sheet.pageHeightIn + 1e-3);
      // Manufacturers centre the grid; a big difference means a typo.
      expect(Math.abs(sheet.pageWidthIn - right - sheet.leftIn)).toBeLessThan(0.03);
      expect(Math.abs(sheet.pageHeightIn - bottom - sheet.topIn)).toBeLessThan(0.03);
      // "30 per sheet" in the name is the grid's count.
      const perSheet = Number(/(\d+) per sheet/.exec(size.use)?.[1]);
      expect(sheet.columns * sheet.rows).toBe(perSheet);
    });
  }

  it("prints sheets onto their sheet, at a fixed orientation", () => {
    expect(stockSheet(LABEL_SIZES.find((s) => s.id === "avery-5160")!)?.columns).toBe(3);
    expect(documentSheet({ sizeId: "avery-l7160" })?.paper).toBe("a4");
    expect(documentSheet({ sizeId: "4x6" })).toBeNull();
    expect(supportsOrientation("avery-5160")).toBe(false);
  });

  it("never turns a custom size into a sheet, which would change how it prints", () => {
    const choice = chooseStock({ shape: "rect", widthIn: 2.625, heightIn: 1 }, "portrait");
    expect(choice.sizeId).toBe(CUSTOM_SIZE_ID);
  });
});

describe("resolveGeometry", () => {
  it("converts at the requested DPI, keeping physical size", () => {
    const at203 = resolveGeometry("4x6", "portrait", 203);
    const at300 = resolveGeometry("4x6", "portrait", 300);
    expect([at203.widthPx, at203.heightPx]).toEqual([812, 1218]);
    expect([at300.widthPx, at300.heightPx]).toEqual([1200, 1800]);
    expect(at300.widthIn).toBe(4);
    expect(at300.dpi).toBe(300);
  });

  it("resolves a custom stock, corner radius included", () => {
    const geometry = resolveGeometry(
      { shape: "rect", widthIn: 3, heightIn: 2, cornerRadiusIn: 0.125 },
      "landscape",
      300,
    );
    expect([geometry.widthPx, geometry.heightPx]).toEqual([600, 900]);
    expect(geometry.cornerRadiusPx).toBe(38); // 0.125 in at 300 DPI, rounded
  });

  it("leaves the bands a receipt printhead never reaches, across the roll", () => {
    // 80 mm paper prints 72 mm: 4 mm a side, 32 dots at 203 DPI.
    const tall = resolveGeometry("receipt80", "portrait", 203);
    expect([tall.unprintableXPx, tall.unprintableYPx]).toEqual([32, 0]);
    const wide = resolveGeometry("receipt80", "landscape", 203);
    expect([wide.unprintableXPx, wide.unprintableYPx]).toEqual([0, 32]);
    // 58 mm paper prints 48 mm: 5 mm a side.
    expect(resolveGeometry("receipt58", "portrait", 300).unprintableXPx).toBe(59);
    // Any length of the same roll keeps them; label stock has none.
    const long = { shape: "rect", widthIn: 80 / 25.4, heightIn: 11 } as const;
    expect(resolveGeometry(long, "portrait", 203).unprintableXPx).toBe(32);
    expect(resolveGeometry("4x6", "portrait").unprintableXPx).toBe(0);
  });

  it("leaves the strips a Brother QL never reaches down each side of DK stock", () => {
    // Brother's QL-800 Raster Command Reference, 2.3.2: 18 dots a side at 300
    // DPI, and 35 dots at each end of a die-cut label (not a continuous roll).
    const cases = [
      ["brother-dk1201", 35],
      ["brother-dk1208", 35],
      ["brother-dk1209", 35],
      ["brother-dk1202", 35],
      ["brother-dk2205", 0],
      ["brother-dk2210", 0],
    ] as const;
    for (const [id, end] of cases) {
      const geometry = resolveGeometry(id, "portrait", 300);
      expect([id, geometry.unprintableXPx, geometry.unprintableYPx]).toEqual([id, 18, end]);
    }
    // The print area widths Brother lists, in its 300 DPI dots, give or take
    // the dot the stock's own width rounds by (29 mm is 343 dots here, 342 in
    // Brother's table).
    const printable = (id: "brother-dk1201" | "brother-dk1208" | "brother-dk1202") => {
      const g = resolveGeometry(id, "portrait", 300);
      return g.widthPx - 2 * g.unprintableXPx;
    };
    expect(Math.abs(printable("brother-dk1201") - 306)).toBeLessThanOrEqual(1);
    expect(Math.abs(printable("brother-dk1208") - 413)).toBeLessThanOrEqual(1);
    expect(Math.abs(printable("brother-dk1202") - 696)).toBeLessThanOrEqual(1);
    // Across the roll whichever way the label is turned, and in 203 DPI dots too.
    const wide = resolveGeometry("brother-dk1201", "landscape", 203);
    expect([wide.unprintableXPx, wide.unprintableYPx]).toEqual([24, 12]);
    const roll = resolveGeometry("brother-dk2205", "landscape", 203);
    expect([roll.unprintableXPx, roll.unprintableYPx]).toEqual([0, 12]);
    expect(hasUnprintableArea(resolveGeometry("brother-dk1202", "portrait", 300))).toBe(true);
  });

  it("has no corner radius on presets or round stock", () => {
    expect(resolveGeometry("4x6", "portrait").cornerRadiusPx).toBe(0);
    expect(
      resolveGeometry({ shape: "round", widthIn: 2, heightIn: 2, cornerRadiusIn: 0.5 }, "portrait")
        .cornerRadiusPx,
    ).toBe(0);
  });
});

describe("documentGeometry", () => {
  it("reads a preset document exactly as resolveGeometry always did", () => {
    const doc = { sizeId: "2x1" as const, orientation: "portrait" as const, dpi: 203 };
    expect(documentGeometry(doc)).toEqual(resolveGeometry("2x1", "portrait", 203));
  });

  it("reads a custom document from its customSize", () => {
    const doc = {
      sizeId: CUSTOM_SIZE_ID,
      customSize: { shape: "rect" as const, widthIn: 2.5, heightIn: 1.5 },
      orientation: "portrait" as const,
      dpi: 300,
    };
    expect(documentGeometry(doc)).toMatchObject({ widthPx: 750, heightPx: 450, dpi: 300 });
  });

  it("refuses a custom id without dimensions rather than guessing", () => {
    expect(() =>
      documentGeometry({ sizeId: CUSTOM_SIZE_ID, orientation: "portrait", dpi: 203 }),
    ).toThrow(/customSize/);
  });
});

describe("names", () => {
  it("names a size as it is on screen, so a 4x6 turned wide reads 6 x 4", () => {
    expect(sizeName("4x6", "portrait")).toBe('4" x 6"');
    expect(sizeName("4x6", "landscape")).toBe('6" x 4"');
    expect(sizeName("2x1", "landscape")).toBe('1" x 2"');
    expect(sizeName("round144", "landscape")).toBe('1.44" round');
  });

  it("names metric stock in millimetres, not 1.969 in", () => {
    const fifty = 50 / 25.4;
    const thirty = 30 / 25.4;
    expect(formatDimensions(fifty, thirty)).toBe("50 x 30 mm");
    expect(sizeName({ shape: "round", widthIn: fifty, heightIn: fifty }, "portrait")).toBe(
      "50 mm round",
    );
  });

  it("says when the corners are rounded", () => {
    expect(
      sizeName({ shape: "rect", widthIn: 3, heightIn: 2, cornerRadiusIn: 0.1 }, "portrait"),
    ).toBe('3" x 2", rounded');
  });
});

describe("supportsOrientation", () => {
  it("is off for round and square stock, on for oblong custom stock", () => {
    expect(supportsOrientation("round108")).toBe(false);
    expect(supportsOrientation("4x4")).toBe(false);
    expect(supportsOrientation({ shape: "rect", widthIn: 3, heightIn: 1 })).toBe(true);
  });
});

describe("validateCustomSize", () => {
  const ok = (value: unknown) => validateCustomSize(value).ok;

  it("accepts sizes within the limits", () => {
    expect(ok({ shape: "rect", widthIn: 0.5, heightIn: 12 })).toBe(true);
    expect(ok({ shape: "rect", widthIn: 8, heightIn: 12 })).toBe(true);
    expect(ok({ shape: "round", widthIn: 2, heightIn: 2 })).toBe(true);
    expect(ok({ shape: "rect", widthIn: 3, heightIn: 2, cornerRadiusIn: 1 })).toBe(true);
  });

  it("rejects nonsense", () => {
    for (const value of [
      null,
      "4x6",
      [],
      {},
      { shape: "hexagon", widthIn: 2, heightIn: 2 },
      { shape: "rect", widthIn: "2", heightIn: 2 },
      { shape: "rect", widthIn: Number.NaN, heightIn: 2 },
      { shape: "rect", widthIn: 0, heightIn: 2 },
      { shape: "rect", widthIn: -3, heightIn: 2 },
      { shape: "rect", widthIn: 0.4, heightIn: 2 },
      { shape: "rect", widthIn: 2, heightIn: 12.5 },
      { shape: "rect", widthIn: 9, heightIn: 10 }, // neither side fits across a printer
      { shape: "round", widthIn: 2, heightIn: 3 },
      { shape: "rect", widthIn: 3, heightIn: 2, cornerRadiusIn: 1.5 },
      { shape: "rect", widthIn: 3, heightIn: 2, cornerRadiusIn: -1 },
      { shape: "rect", widthIn: 3, heightIn: 2, cornerRadiusIn: "big" },
    ]) {
      expect(ok(value), JSON.stringify(value)).toBe(false);
    }
  });

  it("returns a canonical copy: known fields only, zero radius dropped", () => {
    const result = validateCustomSize({
      shape: "rect",
      widthIn: 3,
      heightIn: 2,
      cornerRadiusIn: 0,
      extra: "<script>",
    });
    expect(result).toEqual({ ok: true, size: { shape: "rect", widthIn: 3, heightIn: 2 } });
  });
});

describe("chooseStock", () => {
  it("keeps a genuinely custom size, stored the way the stock runs", () => {
    expect(chooseStock({ shape: "rect", widthIn: 3, heightIn: 1.5 }, "landscape")).toEqual({
      sizeId: "custom",
      customSize: { shape: "rect", widthIn: 1.5, heightIn: 3 },
      orientation: "landscape",
    });
  });

  it("turns a size that is really a preset into that preset", () => {
    expect(chooseStock({ shape: "rect", widthIn: 4, heightIn: 6 }, "portrait")).toEqual({
      sizeId: "4x6",
      orientation: "portrait",
    });
    // 6 x 4 entered on a tall label is 4x6 turned wide.
    expect(chooseStock({ shape: "rect", widthIn: 6, heightIn: 4 }, "portrait")).toEqual({
      sizeId: "4x6",
      orientation: "landscape",
    });
    expect(chooseStock({ shape: "round", widthIn: 1.44, heightIn: 1.44 }, "portrait")).toEqual({
      sizeId: "round144",
      orientation: "portrait",
    });
  });

  it("does not treat rounded corners as the square-cornered preset", () => {
    const choice = chooseStock(
      { shape: "rect", widthIn: 4, heightIn: 6, cornerRadiusIn: 0.1 },
      "portrait",
    );
    expect(choice.sizeId).toBe("custom");
  });
});
