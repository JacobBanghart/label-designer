import { describe, expect, it } from "vite-plus/test";

import { formatMessage, messageArgs, parseMessage } from "./format.ts";

describe("formatMessage", () => {
  it("fills simple arguments", () => {
    expect(formatMessage("Hello {name}!", { name: "Ada" }, "en")).toBe("Hello Ada!");
  });

  it("formats numbers in the locale", () => {
    expect(formatMessage("{n} dots", { n: 1234.5 }, "en")).toBe("1,234.5 dots");
    expect(formatMessage("{n, number} Punkte", { n: 1234.5 }, "de")).toBe("1.234,5 Punkte");
  });

  it("picks plural forms by the locale's rules", () => {
    const pattern = "{count, plural, =0 {No labels} one {# label} other {# labels}}";
    expect(formatMessage(pattern, { count: 0 }, "en")).toBe("No labels");
    expect(formatMessage(pattern, { count: 1 }, "en")).toBe("1 label");
    expect(formatMessage(pattern, { count: 1200 }, "en")).toBe("1,200 labels");
    const fr = "{count, plural, one {# étiquette} other {# étiquettes}}";
    // French counts 0 and 1 as singular.
    expect(formatMessage(fr, { count: 0 }, "fr")).toBe("0 étiquette");
  });

  it("selects by text", () => {
    const pattern = "{kind, select, text {Text} barcode {Barcode} other {Element}}";
    expect(formatMessage(pattern, { kind: "barcode" }, "en")).toBe("Barcode");
    expect(formatMessage(pattern, { kind: "line" }, "en")).toBe("Element");
  });

  it("nests arguments inside plural forms", () => {
    const pattern = "{count, plural, one {# row of {file}} other {# rows of {file}}}";
    expect(formatMessage(pattern, { count: 2, file: "a.csv" }, "en")).toBe("2 rows of a.csv");
  });

  it("quotes braces with apostrophes and leaves other apostrophes alone", () => {
    expect(formatMessage("Type '{{column}}' here", {}, "en")).toBe("Type {{column}} here");
    expect(formatMessage("Don't {verb}", { verb: "panic" }, "en")).toBe("Don't panic");
  });
});

describe("parseMessage", () => {
  it("rejects malformed patterns", () => {
    expect(() => parseMessage("{oops")).toThrow();
    expect(() => parseMessage("stray }")).toThrow();
    expect(() => parseMessage("{n, plural, one {#}}")).toThrow(/other/);
    expect(() => parseMessage("{n, currency}")).toThrow();
  });

  it("lists arguments with how they are used", () => {
    const args = messageArgs(parseMessage("{a} {b, number} {c, plural, other {{d}}}"));
    expect(Object.fromEntries(args)).toEqual({
      a: "simple",
      b: "number",
      c: "plural",
      d: "simple",
    });
  });
});
