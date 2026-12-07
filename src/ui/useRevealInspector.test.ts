import { describe, expect, it } from "vite-plus/test";

import { shouldReveal } from "./useRevealInspector.ts";

describe("revealing the inspector on select", () => {
  it("reveals when something new is selected", () => {
    expect(shouldReveal([], ["a"])).toBe(true);
    expect(shouldReveal(["a"], ["b"])).toBe(true);
    expect(shouldReveal(["a"], ["a", "b"])).toBe(true);
  });

  it("leaves the scroll alone when the selection only shrinks or stays", () => {
    expect(shouldReveal(["a"], [])).toBe(false);
    expect(shouldReveal(["a", "b"], ["a"])).toBe(false);
    expect(shouldReveal(["a"], ["a"])).toBe(false);
  });
});
