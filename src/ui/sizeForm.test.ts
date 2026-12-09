import { describe, expect, it } from "vite-plus/test";

import {
  createDocument,
  setCustomLabelSize,
  setLabelSize,
  setOrientation,
} from "../editor/operations.ts";
import {
  compactSizeName,
  CUSTOM_OPTION,
  LIBRARY_OPTION,
  RECENT_SIZES_LIMIT,
  formFromDocument,
  parseRecentSizes,
  readSizeForm,
  readSizeMenu,
  rememberSize,
  sizeMenu,
  sizeUnitFor,
  type SizeForm,
} from "./sizeForm.ts";

const form = (patch: Partial<SizeForm>): SizeForm => ({
  shape: "rect",
  width: "3",
  height: "2",
  radius: "0",
  ...patch,
});

describe("the Custom size dialog", () => {
  it("opens on the label as it is on screen", () => {
    const wide = setOrientation(createDocument("4x6"), "landscape");
    expect(formFromDocument(wide, "in")).toEqual({
      shape: "rect",
      width: "6",
      height: "4",
      radius: "0",
    });
    expect(formFromDocument(createDocument("2x1"), "mm")).toMatchObject({
      width: "50.8",
      height: "25.4",
    });
    expect(formFromDocument(createDocument("round144"), "in")).toMatchObject({
      shape: "round",
      width: "1.44",
    });
  });

  it("enters sizes in inches or millimetres, never printer dots", () => {
    expect(sizeUnitFor("in")).toBe("in");
    expect(sizeUnitFor("mm")).toBe("mm");
    expect(sizeUnitFor("px")).toBe("in");
  });

  it("reads millimetres into inches", () => {
    const result = readSizeForm(form({ width: "50", height: "30", radius: "2" }), "mm");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.size.widthIn * 25.4).toBeCloseTo(50, 9);
    expect(result.size.heightIn * 25.4).toBeCloseTo(30, 9);
    expect(result.size.cornerRadiusIn! * 25.4).toBeCloseTo(2, 9);
  });

  it("takes a round label's diameter from one field", () => {
    expect(readSizeForm(form({ shape: "round", width: "2", height: "9" }), "in")).toEqual({
      ok: true,
      size: { shape: "round", widthIn: 2, heightIn: 2 },
    });
  });

  // Most of the world writes 50,8 for fifty point eight.
  it("takes a decimal comma", () => {
    const result = readSizeForm(form({ width: "50,8", height: "25,4" }), "mm");
    if (!result.ok) throw new Error(result.reason);
    expect(result.size.widthIn).toBeCloseTo(2, 9);
    expect(result.size.heightIn).toBeCloseTo(1, 9);
  });

  it("accepts the limits exactly, in either unit", () => {
    expect(readSizeForm(form({ width: "0.5", height: "12" }), "in").ok).toBe(true);
    expect(readSizeForm(form({ width: "12.7", height: "304.8" }), "mm").ok).toBe(true);
  });

  it("explains what to fix, in the unit being typed", () => {
    const why = (patch: Partial<SizeForm>, unit: "in" | "mm" = "in") => {
      const result = readSizeForm(form(patch), unit);
      return result.ok ? "" : result.reason;
    };
    expect(why({ width: "" })).toBe("Width and height must be numbers.");
    expect(why({ width: "abc" })).toBe("Width and height must be numbers.");
    expect(why({ width: "0.2" })).toBe("Width and height must be between 0.5 in and 12 in.");
    expect(why({ width: "5", height: "400" }, "mm")).toBe(
      "Width and height must be between 12.7 mm and 304.8 mm.",
    );
    expect(why({ shape: "round", width: "13" })).toBe(
      "The diameter must be between 0.5 in and 12 in.",
    );
    expect(why({ width: "9", height: "10" })).toBe(
      "One side must be 8 in or less, to fit across a printer.",
    );
    expect(why({ radius: "1.5" })).toBe(
      "Corner radius must be between 0 and 1 in (half the shorter side).",
    );
    expect(why({ radius: "-1" })).toMatch(/^Corner radius/);
  });
});

describe("recently used custom sizes", () => {
  const a = { shape: "rect" as const, widthIn: 3, heightIn: 1.5 };
  const b = { shape: "round" as const, widthIn: 2, heightIn: 2 };

  it("puts the latest first, without duplicates, and caps the list", () => {
    expect(rememberSize([a, b], b)).toEqual([b, a]);
    let list: (typeof a | typeof b)[] = [];
    for (let i = 0; i < 9; i++) list = rememberSize(list, { ...a, widthIn: 1 + i / 10 });
    expect(list).toHaveLength(RECENT_SIZES_LIMIT);
    expect(list[0]!.widthIn).toBeCloseTo(1.8);
  });

  it("drops whatever in storage is not a valid size", () => {
    expect(parseRecentSizes([a, { shape: "rect", widthIn: -1, heightIn: 2 }, "x", b])).toEqual([
      a,
      b,
    ]);
    expect(parseRecentSizes("nonsense")).toEqual([]);
  });
});

describe("the Size menu", () => {
  it("tightens sizes written with a decimal comma too", () => {
    expect(compactSizeName('2,25" x 1,25"')).toBe('2¼x1¼"');
    expect(compactSizeName("62,5 x 29 mm")).toBe("62,5x29mm");
  });

  it("names presets by what they are for, then as they would be on screen", () => {
    const wide = setOrientation(createDocument("4x6"), "landscape");
    const menu = sizeMenu(wide, []);
    expect(menu.value).toBe("4x6");
    const shipping = menu.presets.find((o) => o.value === "4x6")!;
    expect(shipping.label).toBe('Shipping label · 6x4"');
    expect(shipping.title).toMatch(/USPS/);
    expect(shipping.short).toBe('6x4"');
    expect(menu.presets.find((o) => o.value === "round108")!.short).toBe('1.08" round');
    expect(menu.presets.find((o) => o.value === "2.25x1.25")!.label).toBe('Barcode label · 1¼x2¼"');
    expect(menu.presets.find((o) => o.value === "round144")!.label).toBe('Round seal · 1.44"');
    expect(menu.presets.find((o) => o.value === "2x1")!.label).toBe('Price label · 1x2"');
    const receipt = menu.presets.find((o) => o.value === "receipt80")!;
    expect(receipt.label).toBe("Receipt · 150x80mm");
    expect(receipt.short).toBe("150x80mm");
  });

  it("lists recent custom sizes, and selects the open one among them", () => {
    const stock = { shape: "rect" as const, widthIn: 3, heightIn: 1.5 };
    const doc = setCustomLabelSize(createDocument("4x6"), stock);
    const menu = sizeMenu(doc, [{ shape: "round", widthIn: 2, heightIn: 2 }, stock]);
    expect(menu.custom).toEqual([
      { value: "recent:0", label: '2" round' },
      { value: "recent:1", label: '3" x 1.5"' },
    ]);
    expect(menu.value).toBe("recent:1");
  });

  it("always shows the open label's own custom size, remembered or not", () => {
    const doc = setCustomLabelSize(createDocument("4x6"), {
      shape: "rect",
      widthIn: 3,
      heightIn: 1.5,
    });
    const menu = sizeMenu(doc, []);
    expect(menu.value).toBe("current");
    expect(menu.custom).toEqual([{ value: "current", label: '3" x 1.5"' }]);
  });

  it("reads a choice back", () => {
    const stock = { shape: "rect" as const, widthIn: 3, heightIn: 1.5 };
    expect(readSizeMenu("2x1", [])).toEqual({ kind: "preset", sizeId: "2x1" });
    expect(readSizeMenu("recent:0", [stock])).toEqual({ kind: "custom", stock });
    expect(readSizeMenu(CUSTOM_OPTION, [])).toEqual({ kind: "dialog" });
    expect(readSizeMenu("current", [])).toEqual({ kind: "none" });
    expect(readSizeMenu("recent:5", [stock])).toEqual({ kind: "none" });
  });
});

describe("the Size menu and the stock library", () => {
  it("lists the everyday presets, and the open label's library stock on its own", () => {
    const doc = createDocument("dymo-30252");
    const menu = sizeMenu(doc, []);
    expect(menu.presets.map((o) => o.value)).not.toContain("dymo-30252");
    expect(menu.library).toEqual([
      expect.objectContaining({ value: "dymo-30252", short: "DYMO 30252" }),
    ]);
    expect(menu.value).toBe("dymo-30252");
    expect(sizeMenu(createDocument("4x6"), []).library).toEqual([]);
  });

  it("opens the library, and reads a library stock as a preset", () => {
    expect(readSizeMenu(LIBRARY_OPTION, [])).toEqual({ kind: "library" });
    expect(readSizeMenu("avery-5160", [])).toEqual({ kind: "preset", sizeId: "avery-5160" });
  });

  it("stands a wide label upright when a sheet is chosen, since sheets don't turn", () => {
    const wide = { ...createDocument("4x6"), orientation: "landscape" as const };
    expect(setLabelSize(wide, "avery-5163").orientation).toBe("portrait");
    expect(setLabelSize(wide, "dymo-30256").orientation).toBe("landscape");
  });
});
