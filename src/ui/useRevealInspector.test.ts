import { describe, expect, it } from "vite-plus/test";

import { revealScrollTop, shouldReveal } from "./useRevealInspector.ts";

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

describe("how far to scroll to the inspector", () => {
  const phone = { panelTop: 565, panelHeight: 279, stickyHeight: 64 };

  it("leaves a tall sidebar alone when the inspector already shows", () => {
    expect(
      revealScrollTop({
        scrollTop: 0,
        panelTop: 60,
        panelHeight: 840,
        stickyHeight: 0,
        targetTop: 300,
      }),
    ).toBeNull();
  });

  it("scrolls a phone's short panel to put the inspector under the tabs", () => {
    // Layers list above: the inspector starts 70px below the tabs, its field off-screen.
    expect(revealScrollTop({ ...phone, scrollTop: 0, targetTop: 565 + 64 + 70 })).toBe(70);
  });

  it("scrolls back up to an inspector above the visible part", () => {
    expect(revealScrollTop({ ...phone, scrollTop: 400, targetTop: 565 + 64 - 330 })).toBe(70);
  });

  it("never scrolls past the top", () => {
    expect(revealScrollTop({ ...phone, scrollTop: 0, targetTop: 565 })).toBe(0);
  });
});
