import { describe, expect, it } from "vite-plus/test";

import { sizeDescription } from "./LibraryPanel.tsx";

describe("sizeDescription", () => {
  it("names the stock the way the Size menu does, never by internal id", () => {
    expect(sizeDescription({ sizeId: "round108", orientation: "portrait", dpi: 203 })).toBe(
      '1.08" round',
    );
    expect(sizeDescription({ sizeId: "2x1", orientation: "portrait", dpi: 203 })).toBe(
      '2" x 1" wide',
    );
  });

  // It used to read '4" x 6" wide', naming the stock one way and the shape the
  // other.
  it("gives the dimensions as on screen, so a 4x6 turned wide is 6 x 4", () => {
    expect(sizeDescription({ sizeId: "4x6", orientation: "landscape", dpi: 203 })).toBe(
      '6" x 4" wide',
    );
  });

  it("names custom stock by its size, and a DPI other than the usual 203", () => {
    expect(
      sizeDescription({
        sizeId: "custom",
        customSize: { shape: "rect", widthIn: 50 / 25.4, heightIn: 30 / 25.4 },
        orientation: "portrait",
        dpi: 300,
      }),
    ).toBe("50 x 30 mm wide, 300 DPI");
    expect(
      sizeDescription({
        sizeId: "custom",
        customSize: { shape: "rect", widthIn: 3, heightIn: 5, cornerRadiusIn: 0.1 },
        orientation: "landscape",
        dpi: 203,
      }),
    ).toBe('5" x 3" wide, rounded corners');
  });
});
