import { describe, expect, it } from "vite-plus/test";

import { parseNumberDraft, showNumber, stepValue } from "./NumberInput.tsx";

describe("parseNumberDraft", () => {
  it("parses complete numbers", () => {
    expect(parseNumberDraft("14")).toBe(14);
    expect(parseNumberDraft("1.25")).toBe(1.25);
    expect(parseNumberDraft("-3")).toBe(-3);
    expect(parseNumberDraft("0")).toBe(0);
    expect(parseNumberDraft(".5")).toBe(0.5);
  });

  /*
   * An emptied field used to read as 0, which set an element's width to the
   * 1 px floor or its position to the label edge the moment you cleared the
   * box to retype it.
   */
  it("treats text that is not a number yet as nothing to commit", () => {
    expect(parseNumberDraft("")).toBeNull();
    expect(parseNumberDraft("  ")).toBeNull();
    expect(parseNumberDraft("-")).toBeNull();
    expect(parseNumberDraft("abc")).toBeNull();
    expect(parseNumberDraft(",")).toBeNull();
    expect(parseNumberDraft("1,2,3")).toBeNull();
  });

  // Most of Europe and Latin America write 1,5 for one and a half.
  it("takes a decimal comma as well as a dot", () => {
    expect(parseNumberDraft("1,5")).toBe(1.5);
    expect(parseNumberDraft("0,125")).toBe(0.125);
    expect(parseNumberDraft("-2,25")).toBe(-2.25);
    expect(parseNumberDraft("12,")).toBe(12);
  });

  it("reads the last separator as the decimal one when both appear", () => {
    expect(parseNumberDraft("1.234,5")).toBe(1234.5);
    expect(parseNumberDraft("1,234.5")).toBe(1234.5);
  });
});

describe("showNumber", () => {
  it("writes the language's decimal separator, without grouping", () => {
    expect(showNumber(1.5, "en")).toBe("1.5");
    expect(showNumber(1.5, "de")).toBe("1,5");
    expect(showNumber(1234.25, "fr")).toBe("1234,25");
    expect(showNumber(1.5, "ja")).toBe("1.5");
    expect(showNumber(12, "de")).toBe("12");
  });

  it("round-trips through parseNumberDraft in every language", () => {
    for (const locale of ["en", "de", "fr", "es", "it", "nl", "pt-BR", "ja", "zh-Hans"]) {
      for (const value of [0, 1.5, -0.25, 101.6, 4]) {
        expect(parseNumberDraft(showNumber(value, locale)), locale).toBe(value);
      }
    }
  });
});

describe("stepValue", () => {
  it("steps without floating-point noise", () => {
    expect(stepValue(0.1, 1, 0.05)).toBe(0.15);
    expect(stepValue(1.25, -1, 0.005)).toBe(1.245);
  });

  it("clamps to min and max", () => {
    expect(stepValue(1, -10, 1, 0)).toBe(0);
    expect(stepValue(98, 10, 1, 1, 99)).toBe(99);
  });
});
