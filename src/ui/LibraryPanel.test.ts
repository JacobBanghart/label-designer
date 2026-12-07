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
    expect(sizeDescription({ sizeId: "4x6", orientation: "landscape", dpi: 203 })).toBe(
      '4" x 6" wide',
    );
  });
});
