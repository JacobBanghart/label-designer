import { describe, expect, it } from "vite-plus/test";

import { hasWebMcp } from "./useWebMcp.ts";

describe("hasWebMcp", () => {
  it("is true only when the browser has a modelContext", () => {
    expect(hasWebMcp({ document: {}, navigator: {} })).toBe(false);
    expect(hasWebMcp({ document: { modelContext: {} }, navigator: {} })).toBe(true);
    expect(hasWebMcp({ navigator: { modelContext: {} } })).toBe(true);
    // Node, like most browsers today.
    expect(hasWebMcp()).toBe(false);
  });
});
