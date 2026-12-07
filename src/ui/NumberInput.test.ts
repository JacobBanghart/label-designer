import { describe, expect, it } from "vite-plus/test";

import { parseNumberDraft } from "./NumberInput.tsx";

describe("parseNumberDraft", () => {
  it("parses complete numbers", () => {
    expect(parseNumberDraft("14")).toBe(14);
    expect(parseNumberDraft("1.25")).toBe(1.25);
    expect(parseNumberDraft("-3")).toBe(-3);
    expect(parseNumberDraft("0")).toBe(0);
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
  });
});
